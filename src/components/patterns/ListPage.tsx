import type {ReactNode} from 'react';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack, VStack} from '@astryxdesign/core/Stack';
import {Text} from '@astryxdesign/core/Text';

type Props = {
  title: string;
  action?: ReactNode;
  isPending: boolean;
  error: Error | null;
  isEmpty: boolean;
  onRetry: () => void;
  children: ReactNode;
};

export function ListPage({title, action, isPending, error, isEmpty, onRetry, children}: Props) {
  return (
    <Card padding={6}>
      <VStack gap={4}>
        <HStack justify="between" align="center" wrap="wrap" gap={3}>
          <Heading level={2}>{title}</Heading>
          {action}
        </HStack>
        {isPending ? <div role="status"><Text>Loading…</Text></div>
          : error ? <div role="alert"><Banner status="error" title="Could not load items"
            description={error.message} endContent={<Button label="Retry" onClick={onRetry} />} /></div>
          : isEmpty ? <EmptyState title="No items yet" description="Items you add appear here." />
          : children}
      </VStack>
    </Card>
  );
}
