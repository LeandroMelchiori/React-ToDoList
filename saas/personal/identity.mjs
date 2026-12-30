// verifySession is supplied by the server. No identity reaches storage before this check.
export async function ownerFor(request, verifySession, allowed) {
  if (!allowed?.issuer || !allowed?.subject || !verifySession) return null;
  const identity = await verifySession(request);
  if (!identity || identity.issuer !== allowed.issuer || identity.subject !== allowed.subject) return null;
  return JSON.stringify([identity.issuer,identity.subject]);
}
