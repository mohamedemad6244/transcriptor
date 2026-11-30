import React, { useState } from 'react';
import Modal from '../ui/Modal';
import UploadCard from './UploadCard';
import { useProjects, useUploadMeeting } from '../../hooks/useApi';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';

interface NewMeetingModalProps {
  onClose: () => void;
  onCreated: (id: string) => void;
  addToast: AddToast;
  defaultProjectId?: number | null;
}

/** Upload or record a meeting. Stays open while recording so nothing is lost. */
export default function NewMeetingModal({ onClose, onCreated, addToast, defaultProjectId = null }: NewMeetingModalProps) {
  const { t } = useI18n();
  const upload = useUploadMeeting();
  const [recording, setRecording] = useState(false);
  const { data: projects = [] } = useProjects();
  const [projectId, setProjectId] = useState<number | null>(defaultProjectId);

  const close = () => {
    if (recording && !confirm(t('A recording is running. Stop it and lose the recording?'))) return;
    onClose();
  };

  const handleUpload = (file: File, context: string) => {
    upload.mutate({ file, context, projectId }, {
      onSuccess: (meeting) => {
        addToast('success', t('Upload complete'), t('Transcription started.'));
        onCreated(meeting.id);
      },
      onError: (error) => addToast('error', t('Upload failed'), error.message),
    });
  };

  return (
    <Modal title={t('New meeting')} onClose={close}>
      <UploadCard
        busy={upload.isPending}
        onUpload={handleUpload}
        onError={(m) => addToast('error', t('Recording'), m)}
        onRecordingChange={setRecording}
      >
        {projects.length > 0 && (
          <div className="mb-4">
            <label className="label">{t('Project (optional)')}</label>
            <select value={projectId ?? ''} onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : null)} className="input">
              <option value="">{t('No project')}</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        )}
      </UploadCard>
    </Modal>
  );
}
