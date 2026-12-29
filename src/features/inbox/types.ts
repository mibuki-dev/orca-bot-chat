export type BotId = string;

export type BotProfile = {
  id: BotId;
  orcaBotId: string;
  hostId?: string;
  hostName?: string;
  name: string;
  role: string;
  monogram: string;
  toneClass: string;
  avatarUrl?: string;
};

export type QuickOption = {
  label: string;
  detail?: string;
  rawLabel?: string;
  recommended?: boolean;
};

export type DecisionQuestion = {
  question: string;
  options: readonly QuickOption[];
};

export type ActionLink = {
  label: string;
  url: string;
};

export type ItemAttachmentImage = {
  name: string;
  url: string;
};

export type ItemAttachmentFile = {
  name: string;
  url?: string;
  size?: number;
  missing?: boolean;
  unavailable?: boolean;
};

export type InboxItemStatus = 'needs_you' | 'answered';

export type InboxItem = {
  uid: string;
  number: number;
  botId: BotId;
  orcaBotId?: string;
  hostId?: string;
  hostName?: string;
  othersEventNum?: number;
  snoozedUntil?: number;
  project: string;
  title: string;
  questionId: string;
  questionKey?: string;
  question: string;
  decisions?: readonly DecisionQuestion[];
  summary: string;
  fullContext: string;
  options: readonly QuickOption[];
  links: readonly ActionLink[];
  images?: readonly ItemAttachmentImage[];
  files?: readonly ItemAttachmentFile[];
  updatedAtMinutesAgo: number;
  updatedLabel: string;
  unread: boolean;
  deferred?: boolean;
  status: InboxItemStatus;
  answerText?: string;
  answeredAtLabel?: string;
};

export type OpenStyle = 'room' | 'sheet';

export type FontSize = 'sm' | 'md' | 'lg';

export type SubchatLimit = '1' | '3' | '5' | 'all';
