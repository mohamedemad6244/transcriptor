import React from 'react';
import MeetingsPage from '../Meetings/MeetingsPage';
import type { AddToast } from '../../App';
import { User } from '../../types';

// Placeholder until the dashboard (roadmap phase 2) lands.
export default function OverviewPage({ onOpen, addToast }: { user: User; onOpen: (id: string) => void; addToast: AddToast }) {
  return <MeetingsPage onOpen={onOpen} addToast={addToast} />;
}
