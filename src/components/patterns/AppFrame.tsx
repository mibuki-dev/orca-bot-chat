import type {ReactNode} from 'react';
import {AppShell} from '@astryxdesign/core/AppShell';
import {Heading} from '@astryxdesign/core/Heading';
import {VStack} from '@astryxdesign/core/Stack';
import {Text} from '@astryxdesign/core/Text';
import {TopNav, TopNavItem} from '@astryxdesign/core/TopNav';

type Props = {
  title: string;
  description: string;
  navigation: readonly {href: string; label: string}[];
  actions?: ReactNode;
  children: ReactNode;
};

export function AppFrame({title, description, navigation, actions, children}: Props) {
  return (
    <AppShell height="auto" variant="surface" topNav={
      <TopNav label="App navigation" heading={<Text weight="semibold">Orca Bot Chat</Text>}
        startContent={<>{navigation.map(item =>
          <TopNavItem key={item.href} href={item.href} label={item.label} />)}</>}
        endContent={actions} />
    }>
      <div className="page-content">
        <VStack gap={6}>
          <VStack gap={2}>
            <Heading level={1}>{title}</Heading>
            <Text color="secondary">{description}</Text>
          </VStack>
          {children}
        </VStack>
      </div>
    </AppShell>
  );
}
