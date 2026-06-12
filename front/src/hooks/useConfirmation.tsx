import { useRef, useState } from 'react';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';

interface ConfirmationOptions {
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'default' | 'destructive';
}

export function useConfirmation() {
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<ConfirmationOptions>({
    title: '',
    description: '',
  });
  const [onConfirm, setOnConfirm] = useState<(() => void) | null>(null);

  // Keep latest state readable by the stable component below.
  const stateRef = useRef({ isOpen, options, onConfirm, setIsOpen });
  stateRef.current = { isOpen, options, onConfirm, setIsOpen };

  const confirm = (confirmOptions: ConfirmationOptions, callback: () => void) => {
    setOptions(confirmOptions);
    setOnConfirm(() => callback);
    setIsOpen(true);
  };

  // Stable component identity across renders. Defining the component inline on
  // every render would change its type and force React to remount the dialog,
  // breaking open/close animations.
  const ConfirmationComponent = useRef(function ConfirmationHost() {
    const s = stateRef.current;
    return (
      <ConfirmationDialog
        open={s.isOpen}
        onOpenChange={s.setIsOpen}
        title={s.options.title}
        description={s.options.description}
        confirmText={s.options.confirmText}
        cancelText={s.options.cancelText}
        variant={s.options.variant}
        onConfirm={() => s.onConfirm?.()}
      />
    );
  }).current;

  return { confirm, ConfirmationComponent };
}