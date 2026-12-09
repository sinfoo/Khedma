// The exact CV and letter that went out with an application, frozen when it is marked sent. Server only.
import { kvGet, kvSet } from "../db";

export interface SentVersion {
  at: string;
  cv: string;
  letter: string;
}

const key = (appId: number) => `apps:sent:${appId}`;
export const getSent = (appId: number) => kvGet<SentVersion | null>(key(appId), null);
export const setSent = (appId: number, v: SentVersion) => kvSet(key(appId), v);
