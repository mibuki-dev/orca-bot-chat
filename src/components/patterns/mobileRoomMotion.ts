export const MOBILE_ROOM_TRANSITION = {
  duration: 0.22,
  ease: [0.22, 1, 0.36, 1] as const,
};

export const MOBILE_LIST_VARIANTS = {
  enter: (dir: 1 | -1) => ({opacity: 0, x: dir < 0 ? 40 : -40}),
  center: {opacity: 1, x: 0},
  exit: {opacity: 0, x: -24, transition: MOBILE_ROOM_TRANSITION},
};

export const MOBILE_ROOM_VARIANTS = {
  enter: {opacity: 0, x: 48},
  center: {opacity: 1, x: 0},
  exit: (dir: 1 | -1) => ({opacity: 0, x: dir * 96, transition: MOBILE_ROOM_TRANSITION}),
};
