import React from 'react';
import EmptyState from '../../components/ui/EmptyState';
import { Construction } from 'lucide-react';
import { useI18n } from '../../i18n';

// Placeholder until roadmap phase 4 lands.
export default function ProjectsPage(_props: Record<string, unknown>) {
  const { t } = useI18n();
  return <EmptyState icon={<Construction className="h-5 w-5" />} title={t('Coming soon')} description="" />;
}
