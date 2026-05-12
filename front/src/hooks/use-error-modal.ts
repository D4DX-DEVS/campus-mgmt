import * as React from "react";

export type ErrorModalConfig = {
  title?: string;
  message?: string;
  statusCode?: number;
};

type ErrorModalState = ErrorModalConfig & { open: boolean };

type Listener = (state: ErrorModalState) => void;

const listeners: Listener[] = [];
let state: ErrorModalState = { open: false };

function dispatchErrorModal(newState: ErrorModalState) {
  state = newState;
  listeners.forEach((l) => l(state));
}

export function showErrorModal(config: ErrorModalConfig): void {
  dispatchErrorModal({ ...config, open: true });
}

export function dismissErrorModal(): void {
  dispatchErrorModal({ ...state, open: false });
}

export function useErrorModal() {
  const [modalState, setModalState] = React.useState<ErrorModalState>(state);

  React.useEffect(() => {
    listeners.push(setModalState);
    return () => {
      const i = listeners.indexOf(setModalState);
      if (i > -1) listeners.splice(i, 1);
    };
  }, []);

  return {
    ...modalState,
    dismiss: () => dispatchErrorModal({ ...state, open: false }),
  };
}
