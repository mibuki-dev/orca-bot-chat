import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {Kbd} from '@astryxdesign/core/Kbd';
import {Layout, LayoutContent} from '@astryxdesign/core/Layout';
import {useI18n, type MessageKey} from '../../i18n';

type ShortcutsDialogProps = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
};

type ShortcutEntry = {
  keys: readonly string[];
  labelKey: MessageKey;
};

const NAV_SHORTCUTS: readonly ShortcutEntry[] = [
  {keys: ['j', 'k'], labelKey: 'kbMoveRow'},
  {keys: ['g g', 'G'], labelKey: 'kbMoveEdge'},
  {keys: ['[', ']'], labelKey: 'kbCycleBot'},
  {keys: ['1', '2', '3', '4'], labelKey: 'kbSwitchTab'},
  {keys: ['Ctrl+d', 'Ctrl+u'], labelKey: 'kbScrollPane'},
];

const ACTION_SHORTCUTS: readonly ShortcutEntry[] = [
  {keys: ['i'], labelKey: 'kbFocusInput'},
  {keys: ['Enter', 'l'], labelKey: 'kbEnterItem'},
  {keys: ['Esc', 'Ctrl+]'], labelKey: 'kbLeaveInput'},
  {keys: ['A'], labelKey: 'kbNewThread'},
  {keys: ['d'], labelKey: 'kbCloseSubchat'},
  {keys: ['s'], labelKey: 'kbToggleLater'},
  {keys: ['o'], labelKey: 'kbOpenLink'},
  {keys: ['r'], labelKey: 'kbRefresh'},
  {keys: [','], labelKey: 'kbOpenSettings'},
  {keys: ['?'], labelKey: 'kbShowHelp'},
];

function ShortcutSection({
  title,
  entries,
}: {
  title: string;
  entries: readonly ShortcutEntry[];
}) {
  const {t} = useI18n();
  return (
    <section className="shortcuts-section">
      <h3 className="shortcuts-section-title">{title}</h3>
      <dl className="shortcuts-list">
        {entries.map((entry) => (
          <div key={entry.labelKey} className="shortcuts-row">
            <dd className="shortcuts-keys">
              {entry.keys.map((k) => (
                <Kbd key={k} keys={k} />
              ))}
            </dd>
            <dt className="shortcuts-desc">{t(entry.labelKey)}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ShortcutsDialog({isOpen, onOpenChange}: ShortcutsDialogProps) {
  const {t} = useI18n();
  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} width={480} maxHeight="90dvh">
      <Layout
        header={
          <DialogHeader
            title={t('shortcutsTitle')}
            subtitle={t('shortcutsSubtitle')}
            onOpenChange={onOpenChange}
            hasDivider
          />
        }
        content={
          <LayoutContent>
            <div className="shortcuts-body">
              <ShortcutSection title={t('shortcutsGroupNav')} entries={NAV_SHORTCUTS} />
              <ShortcutSection title={t('shortcutsGroupAct')} entries={ACTION_SHORTCUTS} />
            </div>
          </LayoutContent>
        }
      />
    </Dialog>
  );
}
