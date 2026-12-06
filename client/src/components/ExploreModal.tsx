import React from 'react';
import { ServerHubModal } from './ServerHubModal';

interface ExploreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenCreateServer?: () => void;
}

export const ExploreModal: React.FC<ExploreModalProps> = ({ isOpen, onClose }) => {
  return <ServerHubModal isOpen={isOpen} initialTab="discover" onClose={onClose} />;
};
