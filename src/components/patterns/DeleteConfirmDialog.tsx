import {useMutation} from '@tanstack/react-query';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {HStack, VStack} from '@astryxdesign/core/Stack';
import {Text} from '@astryxdesign/core/Text';
import {Icon} from '@astryxdesign/core/Icon';

type Item = {id: string; name: string};
type Props = {
  item: Item | null;
  description: string;
  onClose: () => void;
  onDelete: (id: string) => Promise<void>;
};

export function DeleteConfirmDialog(props: Props) {
  // Each item gets a fresh dialog so an old error never carries over.
  return props.item ? <Confirmation key={props.item.id} {...props} item={props.item} /> : null;
}

function Confirmation({item, description, onClose, onDelete}: Props & {item: Item}) {
  const deletion = useMutation({mutationFn: () => onDelete(item.id), onSuccess: onClose});
  return (
    <Dialog isOpen onOpenChange={open => {if (!open && !deletion.isPending) onClose();}}
      purpose={deletion.isPending ? 'required' : 'info'}>
      <VStack gap={4}>
        <DialogHeader title={`Delete "${item.name}"?`} />
        <Text>{description}</Text>
        {deletion.isError && <div role="alert"><Banner status="error" title="Could not delete"
          description="The item was not deleted. Try again." /></div>}
        <HStack justify="end" gap={3} wrap="wrap">
          <Button label="Cancel" isDisabled={deletion.isPending} onClick={onClose} />
          <Button label="Delete" variant="destructive" icon={<Icon icon="default:delete" />} isLoading={deletion.isPending}
            onClick={() => {if (!deletion.isPending) deletion.mutate();}} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
