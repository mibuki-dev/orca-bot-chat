import {createElement} from 'react';
import {ALargeSmall, ArrowUpDown, Globe, Keyboard, ListTree, Mail, Moon, Pencil, Plus, Save, Smartphone, Trash2} from 'lucide-react';

const iconProps = {size: '1em', 'aria-hidden': true} as const;
export const defaultIcons = {
  'default:add': createElement(Plus, iconProps),
  'default:edit': createElement(Pencil, iconProps),
  'default:save': createElement(Save, iconProps),
  'default:delete': createElement(Trash2, iconProps),
  'default:smartphone': createElement(Smartphone, iconProps),
  'default:moon': createElement(Moon, iconProps),
  'default:mail': createElement(Mail, iconProps),
  'default:globe': createElement(Globe, iconProps),
  'default:text-size': createElement(ALargeSmall, iconProps),
  'default:keyboard': createElement(Keyboard, iconProps),
  'default:list-tree': createElement(ListTree, iconProps),
  'default:arrow-up-down': createElement(ArrowUpDown, iconProps),
};
