export function stopCameraStream(stream) {
  stream?.getTracks().forEach(track => track.stop());
}

// A local send confirms only that the browser handed a frame to the SDK, not
// that the model received it or that the subject is visible in the picture.
export function liveCameraStatus({enabled, stream, connected, lastFrameAt, now=Date.now()}) {
  if (!enabled) return {status:'off', frames_sent_recently:false};
  const track=stream?.getVideoTracks?.()[0];
  if (!track || track.readyState!=='live' || !track.enabled || !connected || !lastFrameAt || now-lastFrameAt>4000 || now<lastFrameAt)
    return {status:'unavailable', frames_sent_recently:false};
  return {status:'on', frames_sent_recently:true, note:'Frames were sent recently; this does not establish what is visible.'};
}

// Some phones cannot open both lenses at once, so release the old stream first.
export async function acquireLiveCamera({mediaDevices, facing, previousFacing, previousStream, isCurrent}) {
  stopCameraStream(previousStream);
  const request = async (direction, exact) => {
    const stream = await mediaDevices.getUserMedia({video:{facingMode:exact?{exact:direction}:{ideal:direction},width:640,height:480},audio:false});
    if (!isCurrent()) { stopCameraStream(stream); return null; }
    const actual = stream.getVideoTracks()[0]?.getSettings?.().facingMode;
    if (exact && actual && actual !== direction) { stopCameraStream(stream); throw new Error('Requested camera unavailable'); }
    return {stream, facing:actual || direction};
  };
  try {
    const result = await request(facing, !!previousFacing);
    return result ? {status:'ready', ...result} : {status:'cancelled'};
  } catch {
    if (!isCurrent()) return {status:'cancelled'};
    if (previousFacing) {
      try {
        const result = await request(previousFacing, false);
        if (result && result.facing !== previousFacing) { stopCameraStream(result.stream); return {status:'unavailable'}; }
        return result ? {status:'restored', ...result} : {status:'cancelled'};
      } catch { if (!isCurrent()) return {status:'cancelled'}; }
    }
    return {status:'unavailable'};
  }
}

