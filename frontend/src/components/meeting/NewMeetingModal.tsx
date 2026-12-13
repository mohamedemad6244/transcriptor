import React, { useState } from 'react';
import Modal from '../ui/Modal';
import UploadCard from './UploadCard';
import { useProjects, useUploadMeeting } from '../../hooks/useApi';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';
import Select from '../../components/ui/Select';
import { useAccess } from '../../services/access';

interface NewMeetingModalProps {
  openCloud?: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
  addToast: AddToast;
  defaultProjectId?: number | null;
}

/** Upload or record a meeting. Stays open while recording so nothing is lost. */
export default function NewMeetingModal({ onClose, onCreated, addToast, defaultProjectId = null, openCloud }: NewMeetingModalProps) {
  const { t } = useI18n();
  const upload = useUploadMeeting();
  const [recording, setRecording] = useState(false);
  const { data: projects = [] } = useProjects();
  const [projectId, setProjectId] = useState<number | null>(defaultProjectId);
  const [diarize, setDiarize] = useState(false);
  const { me } = useAccess();
  const myDepartments = me?.departments || [];
  const [departmentId, setDepartmentId] = useState<number | null>(null);

  const close = () => {
    if (upload.isError && !recording && !confirm(t('Close and discard the pending upload?'))) return;
    if (recording && !confirm(t('A recording is running. Stop it and lose the recording?'))) return;
    onClose();
  };

  const handleUpload = (file: File, context: string) => {
    upload.mutate({ file, context, projectId, diarize, departmentId: departmentId ?? myDepartments[0]?.id ?? null }, {
      onSuccess: (meeting) => {
        addToast('success', t('Upload complete'), t('Transcription started.'));
        onCreated(meeting.id);
      },
      onError: (error) => addToast('error', t('Upload failed'), error.message),
    });
  };

  return (
    <Modal title={t('New meeting')} onClose={close}>
      {upload.isError && upload.variables && !recording && (
        <div role="alert" className="mb-4 rounded-xl border border-amber-400 p-3 text-sm">
          <p className="mb-2 break-all">{t('Upload failed')} · {upload.variables.file.name}</p>
          <button className="btn-secondary" onClick={() => {
            const pending = upload.variables;
            if (pending) handleUpload(pending.file, pending.context);
          }}>{t('Retry upload')}</button>
        </div>
      )}
      <UploadCard
        openCloud={openCloud}
        cloud={{projectId, departmentId: departmentId ?? myDepartments[0]?.id ?? null, diarize, onCreated, onProgress: onClose}}
        busy={upload.isPending}
        onUpload={handleUpload}
        onError={(m) => addToast('error', t('Recording'), m)}
        onRecordingChange={setRecording}
      >
        {myDepartments.length > 1 && (
          <div className="mb-4">
            <label className="label">{t('Department')}</label>
            <Select className="w-full" value={String(departmentId ?? myDepartments[0].id)}
              onChange={(v) => setDepartmentId(Number(v))}
              options={myDepartments.map((d) => ({ value: String(d.id), label: d.name }))} />
          </div>
        )}
        {projects.length > 0 && (
          <div className="mb-4">
            <label className="label">{t('Project (optional)')}</label>
            <Select className="w-full" value={projectId ? String(projectId) : ''}
              onChange={(v) => setProjectId(v ? Number(v) : null)}
              options={[{ value: '', label: t('No project') }, ...projects.map((p) => ({ value: String(p.id), label: p.name }))]} />
          </div>
        )}
        <label className="mb-4 flex items-start gap-2.5 rounded-xl border border-neutral-200 p-3 text-sm dark:border-neutral-800">
          <input type="checkbox" checked={diarize} onChange={(e) => setDiarize(e.target.checked)} className="mt-1" />
          <span>
            <span className="font-medium text-neutral-800 dark:text-neutral-200">{t('Detect speakers (who said what)')}</span>
            <span className="mt-0.5 block text-xs leading-5 text-neutral-500 dark:text-neutral-400">
              {t('Uses a separate speaker model. It cannot use your glossary while listening, so English terms are fixed afterwards by the correction step. If it fails, the normal transcription is used.')}
            </span>
          </span>
        </label>
      </UploadCard>
    </Modal>
  );
}
