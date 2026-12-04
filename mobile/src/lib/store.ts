import type { Product } from './api';

// Hand-off between screens of the add flow (route params are strings; these are objects).
type Flow = { product?: Product };
export const flow: Readonly<Flow> = {};
export function setFlow(patch: Flow) {
  Object.assign(flow, patch);
}
