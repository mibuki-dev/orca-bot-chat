import {defineTheme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral/built';
import {defaultIcons} from './defaultIcons';

// Keep theme overrides in this definition; screens use the generated theme.
export const defaultTheme = defineTheme({
  name: 'default',
  extends: neutralTheme,
  icons: defaultIcons,
});
