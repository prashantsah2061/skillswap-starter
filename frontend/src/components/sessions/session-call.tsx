"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  CameraOff,
  Expand,
  Minimize2,
  Mic,
  MicOff,
  MonitorUp,
  MonitorX,
  PhoneOff,
  Signal,
  Users,
} from "lucide-react";
import {
  LiveKitRoom,
  ParticipantTile,
  PreJoin,
  RoomAudioRenderer,
  useConnectionState,
  useParticipants,
  useRoomContext,
  useTracks,
  useTrackToggle,
} from "@livekit/components-react";
import { ConnectionState, Track } from "livekit-client";

type DeviceChoices = {
  audioEnabled: boolean;
  videoEnabled: boolean;
  audioDeviceId: string;
  videoDeviceId: string;
};

type CallCredentials = { serverUrl: string; participantToken: string };

function explainDeviceError(error: unknown, source: "camera" | "microphone" | "screen" = "camera") {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
      return source === "screen"
        ? "Screen sharing permission was denied. Try again and choose a screen, window, or tab to share."
        : `${source === "microphone" ? "Microphone" : "Camera or microphone"} access was denied. Allow access in your browser settings, then try again.`;
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return source === "screen"
        ? "No shareable screen or window is available in this browser."
        : "No camera or microphone was found. Connect a device or continue with that device turned off.";
    }
    if (error.name === "NotReadableError" || error.name === "TrackStartError") return `Your ${source === "screen" ? "screen capture" : source} is busy or unavailable. Close other apps using it and try again.`;
    if (error.name === "SecurityError") return "Your browser blocked media access. Open SkillSwap over HTTPS and check your browser permissions.";
  }
  return error instanceof Error ? error.message : "A camera or microphone could not be started.";
}

export function SessionCall({ sessionId }: { sessionId: string }) {
  const [credentials, setCredentials] = useState<CallCredentials | null>(null);
  const [choices, setChoices] = useState<DeviceChoices | null>(null);
  const [error, setError] = useState("");
  const [capability, setCapability] = useState<"checking" | "available" | "unsupported">("checking");
  const [starting, setStarting] = useState(false);
  const leaving = useRef(false);
  const router = useRouter();

  useEffect(() => {
    setCapability(typeof window !== "undefined" && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia ? "available" : "unsupported");
  }, []);

  const startCall = useCallback(async (deviceChoices: DeviceChoices) => {
    if (starting) return;
    setStarting(true);
    setError("");
    try {
      const response = await fetch(`/api/sessions/${sessionId}/call-token`, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        if (body?.error?.code === "MFA_REQUIRED") throw new Error("Complete second-factor verification before joining this session.");
        if (response.status === 401) throw new Error("Your sign-in expired. Sign in again to join this session.");
        if (body?.error?.code === "SESSION_NOT_CONFIRMED") throw new Error("This session is no longer confirmed, so it cannot be joined.");
        if (response.status === 404) throw new Error("This session is unavailable or you are not a member of its match.");
        throw new Error(body?.error?.message || "The video session could not be started. Try again.");
      }
      const data = body?.data as CallCredentials | undefined;
      if (!data?.serverUrl || !data.participantToken) throw new Error("The video service returned an invalid connection response.");
      setChoices(deviceChoices);
      setCredentials(data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The video session could not be started. Try again.");
    } finally {
      setStarting(false);
    }
  }, [sessionId, starting]);

  function leaveCall() {
    leaving.current = true;
    setCredentials(null);
    setChoices(null);
    router.push("/sessions");
  }

  return <section className="session-call-page">
    <div className="session-call-heading">
      <div><p className="eyebrow">SKILLSWAP VIDEO SESSION</p><h1>Meet your learning partner</h1><p className="subtitle">Your scheduled session is private to the two people in this match.</p></div>
      <Link className="button secondary" href={`/sessions/${sessionId}`}>Session details</Link>
    </div>

    {error && <div className="call-error" role="alert"><strong>Could not join</strong><p>{error}</p><button className="text-button" onClick={() => setError("")}>Dismiss</button></div>}
    {capability === "checking" && <div className="card call-state" role="status">Checking camera and microphone support…</div>}
    {capability === "unsupported" && <div className="card call-state" role="alert"><h2>Camera and microphone unavailable</h2><p>Use a modern browser on a secure HTTPS connection, then allow camera and microphone access.</p><Link className="button secondary" href={`/sessions/${sessionId}`}>Back to session details</Link></div>}
    {capability === "available" && !credentials && <div className="call-prejoin card">
      <div className="call-prejoin-copy"><p className="eyebrow">BEFORE YOU JOIN</p><h2>Check your setup</h2><p className="muted">Choose your camera and microphone. You can turn either one off before joining.</p></div>
      <PreJoin
        persistUserChoices={false}
        joinLabel={starting ? "Connecting…" : "Join video session"}
        onError={(reason) => setError(explainDeviceError(reason))}
        onSubmit={(values) => { void startCall(values); }}
        className="skillswap-prejoin"
      />
      {starting && <p className="call-inline-status" role="status">Securely connecting to your session…</p>}
      <p className="call-privacy-note">Your preview stays on this device until you join. Leaving ends your connection and releases your devices.</p>
    </div>}
    {credentials && choices && <LiveKitRoom
      key={credentials.participantToken}
      serverUrl={credentials.serverUrl}
      token={credentials.participantToken}
      connect
      audio={choices.audioEnabled ? { deviceId: choices.audioDeviceId || undefined } : false}
      video={choices.videoEnabled ? { deviceId: choices.videoDeviceId || undefined } : false}
      options={{ adaptiveStream: true, dynacast: true }}
      onError={(reason) => setError(explainDeviceError(reason))}
      onMediaDeviceFailure={(failure, kind) => setError(`${kind === "audioinput" ? "Microphone" : "Camera"} problem: ${failure ? String(failure).toLowerCase().replaceAll("_", " ") : "device unavailable"}. Check permissions and device settings.`)}
      onDisconnected={() => {
        if (!leaving.current) {
          setError("Your video connection ended. You can check your devices and rejoin this session.");
          setCredentials(null);
          setChoices(null);
        }
      }}
      className="skillswap-livekit-room"
    >
      <ActiveCall onLeave={leaveCall} onDeviceError={(reason) => setError(explainDeviceError(reason))} />
    </LiveKitRoom>}
  </section>;
}

function ActiveCall({ onLeave, onDeviceError }: { onLeave: () => void; onDeviceError: (error: Error) => void }) {
  const state = useConnectionState();
  const participants = useParticipants();
  const cameraTracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }]);
  const screenTracks = useTracks([{ source: Track.Source.ScreenShare, withPlaceholder: false }]);
  const screenTrack = screenTracks[0];
  const primaryTrack = screenTrack ?? cameraTracks.find(track => !track.participant.isLocal) ?? cameraTracks[0];
  const isCameraOff = primaryTrack?.source === Track.Source.Camera
    && (!primaryTrack.publication || primaryTrack.publication.isMuted);
  const secondaryTracks = primaryTrack?.source === Track.Source.ScreenShare
    ? cameraTracks
    : cameraTracks.filter(track => track.participant.identity !== primaryTrack?.participant.identity);
  const connecting = state === ConnectionState.Connecting || state === ConnectionState.Reconnecting;
  const callRoot = useRef<HTMLDivElement>(null);

  return <div className="active-call" ref={callRoot}>
    <div className="active-call-topline">
      <div><p className="eyebrow">LIVE SESSION</p><h2>Learning together</h2><p className="call-participant-count">{participants.length} {participants.length === 1 ? "person" : "people"} in this session</p></div>
      <div className={`call-connection-status ${state === ConnectionState.Connected ? "is-connected" : ""}`} role="status"><Signal size={16} aria-hidden="true" />{state === ConnectionState.Reconnecting ? "Reconnecting…" : state === ConnectionState.Connecting ? "Connecting…" : state === ConnectionState.Connected ? "Connected" : "Disconnected"}</div>
    </div>
    {connecting && <p className="call-reconnect-message" role="status">Your connection is being restored. Keep this page open.</p>}
    {screenTrack && <p className="call-sharing-status" role="status"><MonitorUp size={16} aria-hidden="true" />{screenTrack.participant.isLocal ? "You are" : `${displayName(screenTrack.participant)} is`} sharing a screen</p>}
    <div className={`call-video-stage ${secondaryTracks.length ? "has-rail" : ""}`} role="region" aria-label="Video call stage">
      {primaryTrack ? <div className={`call-main-video ${primaryTrack.source === Track.Source.ScreenShare ? "is-screen-share" : ""}`}>
        <ParticipantTile trackRef={primaryTrack} />
        <div className="call-video-caption">
          <strong>{displayName(primaryTrack.participant)}</strong>
          {primaryTrack.source === Track.Source.ScreenShare
            ? <span>Screen share</span>
            : isCameraOff && <span>{primaryTrack.participant.isLocal ? "Your camera is off" : "Camera is off"}</span>}
        </div>
      </div> : <div className="call-stage-empty" role="status"><Users size={38} aria-hidden="true" /><h3>Waiting for your partner</h3><p>Your video call is ready. Your partner will appear here when they join.</p></div>}
      {secondaryTracks.length > 0 && <div className="call-participant-rail" aria-label="Other participants">
        {secondaryTracks.map(track => <div className="call-rail-tile" key={`${track.participant.identity}-${track.source}`}>
          <ParticipantTile trackRef={track} />
          <span className="call-rail-name">{displayName(track.participant)}{track.participant.isLocal ? " · You" : ""}</span>
        </div>)}
      </div>}
    </div>
    <RoomAudioRenderer />
    <CallControls callRoot={callRoot} onLeave={onLeave} onDeviceError={onDeviceError} />
  </div>;
}

function displayName(participant: { isLocal: boolean; name?: string }) {
  return participant.isLocal ? "You" : participant.name || "Your learning partner";
}

function CallControls({ callRoot, onLeave, onDeviceError }: {
  callRoot: { current: HTMLDivElement | null };
  onLeave: () => void;
  onDeviceError: (error: Error) => void;
}) {
  const microphone = useTrackToggle({
    source: Track.Source.Microphone,
    onDeviceError: error => onDeviceError(new Error(explainDeviceError(error, "microphone"))),
  });
  const camera = useTrackToggle({
    source: Track.Source.Camera,
    onDeviceError: error => onDeviceError(new Error(explainDeviceError(error, "camera"))),
  });
  const screenShare = useTrackToggle({
    source: Track.Source.ScreenShare,
    onDeviceError: error => onDeviceError(new Error(explainDeviceError(error, "screen"))),
  });
  const room = useRoomContext();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const [screenShareSupported, setScreenShareSupported] = useState(false);
  const [fullscreenError, setFullscreenError] = useState("");

  useEffect(() => {
    const updateFullscreen = () => setIsFullscreen(document.fullscreenElement === callRoot.current);
    setFullscreenSupported(Boolean(document.fullscreenEnabled && callRoot.current?.requestFullscreen));
    setScreenShareSupported(Boolean(window.isSecureContext && navigator.mediaDevices?.getDisplayMedia));
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", updateFullscreen);
      if (document.fullscreenElement === callRoot.current) void document.exitFullscreen().catch(() => {});
    };
  }, [callRoot]);

  async function toggleFullscreen() {
    const element = callRoot.current;
    if (!element) return;
    setFullscreenError("");
    try {
      if (document.fullscreenElement === element) await document.exitFullscreen();
      else await element.requestFullscreen();
    } catch {
      setFullscreenError("Full-screen mode could not be started. Your browser may block this action.");
    }
  }

  function leaveCall() {
    onLeave();
    void room.disconnect();
  }

  return <>
    {fullscreenError && <p className="call-fullscreen-error" role="status">{fullscreenError}</p>}
    {!screenShareSupported && <p className="call-control-hint" role="status">Screen sharing is unavailable in this browser.</p>}
    <div className="call-controls" role="group" aria-label="Call controls">
    <button type="button" {...microphone.buttonProps} className={`call-control ${microphone.enabled ? "" : "is-off"}`} aria-label={microphone.enabled ? "Mute microphone" : "Unmute microphone"} aria-pressed={microphone.enabled} title={microphone.enabled ? "Mute microphone" : "Unmute microphone"} disabled={microphone.pending}>
      {microphone.enabled ? <Mic size={21} aria-hidden="true" /> : <MicOff size={21} aria-hidden="true" />}<span>{microphone.enabled ? "Mute" : "Unmute"}</span>
    </button>
    <button type="button" {...camera.buttonProps} className={`call-control ${camera.enabled ? "" : "is-off"}`} aria-label={camera.enabled ? "Turn camera off" : "Turn camera on"} aria-pressed={camera.enabled} title={camera.enabled ? "Turn camera off" : "Turn camera on"} disabled={camera.pending}>
      {camera.enabled ? <Camera size={21} aria-hidden="true" /> : <CameraOff size={21} aria-hidden="true" />}<span>{camera.enabled ? "Camera on" : "Camera off"}</span>
    </button>
    <button type="button" {...screenShare.buttonProps} className={`call-control ${screenShare.enabled ? "is-sharing" : ""}`} aria-label={screenShare.enabled ? "Stop screen sharing" : screenShareSupported ? "Share screen" : "Screen sharing unavailable"} aria-pressed={screenShare.enabled} title={screenShareSupported ? screenShare.enabled ? "Stop screen sharing" : "Share screen" : "Screen sharing is unavailable in this browser"} disabled={!screenShareSupported || screenShare.pending}>
      {screenShare.enabled ? <MonitorX size={21} aria-hidden="true" /> : <MonitorUp size={21} aria-hidden="true" />}<span>{screenShare.enabled ? "Stop sharing" : "Share screen"}</span>
    </button>
    <button type="button" className="call-control" onClick={() => void toggleFullscreen()} aria-label={isFullscreen ? "Exit full-screen mode" : "Enter full-screen mode"} aria-pressed={isFullscreen} title={isFullscreen ? "Exit full screen" : "Enter full screen"} disabled={!fullscreenSupported}>
      {isFullscreen ? <Minimize2 size={21} aria-hidden="true" /> : <Expand size={21} aria-hidden="true" />}<span>{isFullscreen ? "Exit full screen" : "Full screen"}</span>
    </button>
    <button type="button" className="call-control call-leave" onClick={leaveCall} aria-label="End call and leave session" title="End call and leave session"><PhoneOff size={21} aria-hidden="true" /><span>End call</span></button>
    </div>
  </>;
}
