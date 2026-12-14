import React from 'react';
import { useAuth } from '../../../../../context/Auth';
import {
  ProfileSection,
  ProfileContentWrapper,
  ProfileInfoRow,
  ProfileSharedProps,
} from './shared';

export const IdentityProviderProfile: React.FC<ProfileSharedProps> = ({
  variant = 'card',
}) => {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <ProfileSection title="Account">
      <ProfileContentWrapper variant={variant}>
        <ProfileInfoRow label="Name" value={user.name} variant={variant} />
        <ProfileInfoRow label="Email" value={user.email} variant={variant} />
      </ProfileContentWrapper>
    </ProfileSection>
  );
};
