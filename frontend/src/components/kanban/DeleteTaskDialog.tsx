import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { api, type Task } from '@/lib/api'

interface DeleteTaskDialogProps {
  task: Task | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted?: () => void
}

export function DeleteTaskDialog(props: DeleteTaskDialogProps) {
  if (!props.open || !props.task) return null
  return <DeleteTaskDialogContent {...props} task={props.task} />
}

function DeleteTaskDialogContent({ task, open, onOpenChange, onDeleted }: DeleteTaskDialogProps & { task: Task }) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: () => api.tasks.delete(task.id),
    onSuccess: () => {
      onOpenChange(false)
      onDeleted?.()
      queryClient.setQueryData<Task[]>(['tasks'], (current) => current?.filter((item) => item.id !== task.id))
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
    },
  })

  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!mutation.isPending) onOpenChange(next) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Task</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to delete "{task.title}"? This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.isError && <p role="alert" className="kp-action-error">Couldn't delete #{task.number}. Check the server and try again.</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => { event.preventDefault(); mutation.mutate() }}
            disabled={mutation.isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {mutation.isPending ? 'Deleting...' : mutation.isError ? 'Try again' : 'Delete'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
