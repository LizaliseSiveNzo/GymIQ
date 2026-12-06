// A network or history failure does not establish that access was revoked.
export function coachAccessAfterFailure(previous, status) {
  if (status===401 || status===403) return {enabled:false};
  return previous?.enabled ? previous : {enabled:false,unavailable:true};
}
