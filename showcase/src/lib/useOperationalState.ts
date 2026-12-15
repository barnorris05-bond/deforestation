"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  dispatchAlert,
  getOperationalServerSnapshot,
  getOperationalSnapshot,
  submitFieldVerdict,
  subscribeToOperationalState,
} from "@/lib/portalStorage";
import type {
  DispatchAlertInput,
  DispatchResult,
  FieldVerdictInput,
  OperationalState,
  VerdictResult,
} from "@/types/alerts";

export function useOperationalState(): {
  state: OperationalState;
  dispatchAlert: (input: DispatchAlertInput) => DispatchResult;
  submitFieldVerdict: (input: FieldVerdictInput) => VerdictResult;
} {
  const state = useSyncExternalStore(
    subscribeToOperationalState,
    getOperationalSnapshot,
    getOperationalServerSnapshot
  );

  const dispatch = useCallback(
    (input: DispatchAlertInput) => dispatchAlert(input),
    []
  );
  const verify = useCallback(
    (input: FieldVerdictInput) => submitFieldVerdict(input),
    []
  );

  return {
    state,
    dispatchAlert: dispatch,
    submitFieldVerdict: verify,
  };
}
