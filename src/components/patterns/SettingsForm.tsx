import {useState, type FormEvent} from 'react';
import {useMutation} from '@tanstack/react-query';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {HStack, VStack} from '@astryxdesign/core/Stack';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Icon} from '@astryxdesign/core/Icon';

type Props = {initialName: string; onSave: (name: string) => Promise<void>};

export function SettingsForm({initialName, onSave}: Props) {
  const [name, setName] = useState(initialName);
  const [savedName, setSavedName] = useState(initialName);
  const save = useMutation({mutationFn: onSave, onSuccess: (_, value) => setSavedName(value)});
  const normalizedName = name.trim();
  const isUnchanged = normalizedName === savedName;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!save.isPending && normalizedName && !isUnchanged) save.mutate(normalizedName);
  }

  return (
    <form onSubmit={submit}>
      <VStack gap={4}>
        <TextInput label="Display name" value={name} isRequired isReadOnly={save.isPending}
          onChange={value => {setName(value); save.reset();}} />
        {save.isError && <div role="alert"><Banner status="error" title="Could not save"
          description="Your input is still here. Try saving again." /></div>}
        {save.isSuccess && <div role="status"><Banner status="success" title="Saved" /></div>}
        <HStack gap={3}>
          <Button label="Save" type="submit" variant="primary" icon={<Icon icon="default:save" />} isLoading={save.isPending}
            isDisabled={!normalizedName || isUnchanged} />
          <Button label="Reset changes" isDisabled={save.isPending || isUnchanged}
            onClick={() => {setName(savedName); save.reset();}} />
        </HStack>
      </VStack>
    </form>
  );
}
