import React, { useState } from 'react';
import Modal from '../ui/Modal';
import UploadCard from './UploadCard';
import { useUploadMeeting } from '../../hooks/useApi';
import { useI18n } from '../../i18n';
import type { AddToast } from '../../App';

interface NewMeetingModalProps {
  onClose: () => void;
  onCreated: (id: string) => void;
  addToast: AddToast;
}

/** Upload or record a meeting. Stays open while recording so nothing is lost. */
export default function NewMeetingModal({ onClose, onCreated, addToast }: NewMeetingModalProps) {
  const { t } = useI18n();
  const upload = useUploadMeeting();
  const [recording, setRecording] = useState(false);

  const close = () => {
    if (recording && !confirm(t('A recording is running. Stop it and lose the recording?'))) return;
    onClose();
  };

  const handleUpload = (file: File, context: string) => {
    upload.mutate({ file, context }, {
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
      />
    </Modal>
  );
}
