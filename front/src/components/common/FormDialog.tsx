import { ReactNode, useState } from 'react';
import { FieldValues, UseFormReturn } from 'react-hook-form';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Form } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Loader2 } from 'lucide-react';

interface FormDialogProps<T extends FieldValues> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** react-hook-form instance (use with zodResolver for schema validation). */
  form: UseFormReturn<T>;
  onSubmit: (values: T) => void | Promise<void>;
  submitText?: string;
  cancelText?: string;
  /** Overrides form.formState.isSubmitting (e.g. react-query mutation.isPending). */
  isSubmitting?: boolean;
  contentClassName?: string;
  children: ReactNode;
}

/**
 * Standard create/edit dialog wired to react-hook-form.
 *
 * - Validates via the form's resolver (zod) and shows inline FormMessage errors.
 * - Disables submit and shows a spinner while submitting.
 * - Guards against losing unsaved changes: closing a dirty form asks first.
 *
 * Usage:
 *   const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues });
 *   <FormDialog open={open} onOpenChange={setOpen} title="Edit thing" form={form} onSubmit={save}>
 *     <FormField control={form.control} name="name" render={({ field }) => (
 *       <FormItem><FormLabel>Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
 *     )} />
 *   </FormDialog>
 */
export function FormDialog<T extends FieldValues>({
  open,
  onOpenChange,
  title,
  description,
  form,
  onSubmit,
  submitText = 'Save',
  cancelText = 'Cancel',
  isSubmitting,
  contentClassName,
  children,
}: FormDialogProps<T>) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // Subscribe to these formState slices during render (RHF tracks reads via Proxy).
  const { isDirty, isSubmitting: formSubmitting } = form.formState;
  const submitting = isSubmitting ?? formSubmitting;

  const requestClose = (next: boolean) => {
    if (!next && isDirty && !submitting) {
      setConfirmDiscard(true);
      return;
    }
    onOpenChange(next);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={requestClose}>
        <DialogContent className={contentClassName ?? 'sm:max-w-[480px]'}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {children}
              <DialogFooter className="gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => requestClose(false)} disabled={submitting}>
                  {cancelText}
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {submitText}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title="Discard changes?"
        description="You have unsaved changes. Closing now will discard them."
        confirmText="Discard"
        cancelText="Keep editing"
        variant="destructive"
        onConfirm={() => onOpenChange(false)}
      />
    </>
  );
}
