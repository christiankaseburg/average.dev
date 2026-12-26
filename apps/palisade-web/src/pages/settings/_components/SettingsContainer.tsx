import { useNavigate } from 'react-router-dom';
import { SettingsView } from './SettingsView';

export function SettingsContainer() {
  const navigate = useNavigate();

  return <SettingsView onBack={() => navigate('/')} />;
}
