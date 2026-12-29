import {render, screen} from '@testing-library/react';
import {expect, it} from 'vitest';
import {Theme} from '@astryxdesign/core/theme';
import {Icon} from '@astryxdesign/core/Icon';
import {defaultTheme} from './defaultTheme';

it('resolves both extended icon names and inherited built-in icons from the theme', () => {
  render(<Theme theme={defaultTheme}>
    <Icon icon="default:add" label="Add" />
    <Icon icon="default:edit" label="Edit" />
    <Icon icon="default:save" label="Save" />
    <Icon icon="default:delete" label="Delete" />
    <Icon icon="default:smartphone" label="Device" />
    <Icon icon="default:moon" label="Theme" />
    <Icon icon="default:mail" label="Unread" />
    <Icon icon="default:text-size" label="Text size" />
    <Icon icon="default:keyboard" label="Keyboard" />
    <Icon icon="default:list-tree" label="Sub-thread count" />
    <Icon icon="default:arrow-up-down" label="Bot order" />
    <Icon icon="search" label="Search" />
  </Theme>);
  for (const name of ['Add', 'Edit', 'Save', 'Delete', 'Device', 'Theme', 'Unread', 'Text size', 'Keyboard', 'Sub-thread count', 'Bot order', 'Search']) {
    expect(screen.getByRole('img', {name}).querySelector('svg')).not.toBeNull();
  }
});
