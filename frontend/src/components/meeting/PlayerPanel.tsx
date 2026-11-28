import React, { forwardRef } from 'react';
import { apiService } from '../../services/api';

interface PlayerPanelProps {
  meetingId: string;
  hasVideo: boolean;
  onTimeUpdate: (seconds: number) => void;
}

// One element plays both audio and video files.
const PlayerPanel = forwardRef<HTMLVideoElement, PlayerPanelProps>(function PlayerPanel(
  { meetingId, hasVideo, onTimeUpdate },
  ref,
) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
      <video
        ref={ref}
        src={apiService.mediaUrl(meetingId)}
        controls
        preload="metadata"
        onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
        className={`w-full ${hasVideo ? 'max-h-72 bg-black' : 'h-14'}`}
      />
    </div>
  );
});

export default PlayerPanel;
