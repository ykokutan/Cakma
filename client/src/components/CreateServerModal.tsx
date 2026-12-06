import React from 'react';
import { ServerHubModal } from './ServerHubModal';

interface CreateServerModalProps {
  onClose: () => void;
}

export const CreateServerModal: React.FC<CreateServerModalProps> = ({ onClose }) => {
  return <ServerHubModal isOpen={true} initialTab="create" onClose={onClose} />;
};
