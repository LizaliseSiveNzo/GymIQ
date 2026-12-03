export function stopCameraStream(stream) {
  stream?.getTracks().forEach(track => track.stop());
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

