import { useNavigate } from 'react-router-dom';
import { LandingView } from './LandingView';

export function LandingContainer() {
  const navigate = useNavigate();

  return (
    <LandingView
      onOpenGame={() => navigate('/game')}
      onOpenDevStudio={() => navigate('/dev-studio')}
      onOpenSettings={() => navigate('/settings')}
    />
  );
}
