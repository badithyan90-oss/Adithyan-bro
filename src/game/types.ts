export type AtmosphereMode = 'misty' | 'morning' | 'dusk';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type LanguageCode = 'ml' | 'en' | 'manglish';

export type ControlMode = 'joystick' | 'dpad' | 'keyboard';

export type CameraViewMode = 'third' | 'first' | 'top';

export type PlayerPosture = 'stand' | 'crouch' | 'sit' | 'lie';

export type GiantManPhase = 'hidden' | 'approaching' | 'searching' | 'chasing' | 'returning';

export type FruitKind = 'mango' | 'coconut' | 'jackfruit';

export type PlaneCrashPhase = 'idle' | 'falling' | 'countdown' | 'exploded';

export type TsunamiPhase = 'countdown' | 'tsunami_warning' | 'flooding' | 'receding' | 'mud_hospital' | 'completed';

export type VoiceSignalType = 'offer' | 'answer' | 'ice';

export type FriendStatus = {
  id: string;
  name: string;
  x: number;
  z: number;
  color: number;
  found: boolean;
  foundBy?: string;
};

export type BoatState = {
  id: string;
  x: number;
  z: number;
  rotY: number;
  occupantId: string | null;
};

export type RemotePlayerState = {
  id: string;
  name: string;
  color: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  inBoat: boolean;
  boatId: string | null;
  health: number;
  rescuedCount: number;
  posture?: PlayerPosture;
  isGhost?: boolean;
  isCaptured?: boolean;
  micOn?: boolean;
  signalText?: string;
  signalAt?: number;
};

export type RoomStateSnapshot = {
  roomCode: string;
  players: RemotePlayerState[];
  friends: FriendStatus[];
  boats: BoatState[];
  victory: boolean;
  startedAt: number;
  completedAt: number | null;
};

export type PredatorAlert = {
  animalName: string;
  distance: number;
  level: 'caution' | 'danger';
};

export type AnimalRadarDot = {
  x: number;
  z: number;
  isPredator: boolean;
  name: string;
};

export type ChatSignalMessage = {
  id: string;
  senderName: string;
  senderColor: number;
  text: string;
  timestamp: number;
};

export type HudSnapshot = {
  connected: boolean;
  roomCode: string;
  playerId: string;
  playerCount: number;
  players: RemotePlayerState[];
  friends: FriendStatus[];
  boats: BoatState[];
  foundCount: number;
  totalFriends: number;
  nearestFriend: { name: string; distance: number; angleDiff: number } | null;
  playerX: number;
  playerZ: number;
  playerRotY: number;
  cameraYaw: number;
  inBoat: boolean;
  nearBoatId: string | null;
  health: number;
  stamina: number;
  isSprinting: boolean;
  predatorAlert: PredatorAlert | null;
  radarAnimals: AnimalRadarDot[];
  victory: boolean;
  knockedOut: boolean;
  elapsedSeconds: number;
  atmosphere: AtmosphereMode;
  muted: boolean;
  signals: ChatSignalMessage[];
  nearCampfire: boolean;
  nearbyWildlife: string | null;
  cameraView: CameraViewMode;
  moveSpeedScale: number;
  lookSensitivity: number;
  autoWalk: boolean;
  isCrouching: boolean;
  posture: PlayerPosture;
  isScoped: boolean;
  isGhost: boolean;
  isSwimming: boolean;
  inCreek: boolean;
  nearTreeClimb: boolean;
  isClimbing: boolean;
  nearErumaadam: boolean;
  inErumaadam: boolean;
  nearChair: boolean;
  nearBed: boolean;
  treehouses: { x: number; z: number }[];
  grassHuts: { x: number; z: number }[];
  inGrassHut: boolean;
  nearFruit: { id: string; kind: FruitKind; label: string } | null;
  nearMeat: { id: string; label: string } | null;
  giantAlert: { phase: GiantManPhase; distance: number; isHidingSafe: boolean } | null;
  giantPos: { x: number; z: number } | null;
  tribalAlert: { distance: number; count: number; isHidingSafe: boolean } | null;
  tribalZone: { x: number; z: number };
  isCaptured: boolean;
  cageProgress: number;
  nearCapturedFriend: boolean;
  crashPhase: PlaneCrashPhase;
  crashCountdown: number;
  crashDistance: number;
  crashBlastRadius: number;
  micEnabled: boolean;
  voicePeers: number;
  inCity: boolean;
  inBungalow: boolean;
  bungalowRoom: string | null;
  nearBungalowTv: boolean;
  tvOn: boolean;
  nearChayakada: boolean;
  nearThunikada: boolean;
  nearExitSign: boolean;
  graphicsQuality: GraphicsQuality;
  lightLevel: number;
  torchOn: boolean;
  bloodIntensity: number;
  nearVehicle: { index: number; kind: 'bus' | 'car' | 'auto' | 'bike'; label: string } | null;
  drivingVehicle: { kind: 'bus' | 'car' | 'auto' | 'bike'; label: string; speedKmh: number } | null;
  tribalsDancing: boolean;
  tribalRaidPhase: 'idle' | 'marching' | 'hunting' | 'retreating';
  tribalRaidCount: number;
  tsunamiPhase: TsunamiPhase;
  tsunamiCountdown: number;
  onRescueLog: boolean;
  nearRescueLog: boolean;
  nearChildId: string | null;
  nearTrappedResidentId: string | null;
  childrenRescued: number;
  childrenTotal: number;
  residentsRescued: number;
  residentsTotal: number;
  inHospital: boolean;
  isDoctor: boolean;
  nearDoctorStation: boolean;
  nearPatientId: string | null;
  patientsHealed: number;
  patientsTotal: number;
  waterDepth: number;
  activeSpeech: { speaker: string; text: string; role: 'child' | 'resident' | 'doctor' | 'citizen' | 'system' } | null;
  policeActive: boolean;
  policeCount: number;
};

export type ClientToServerMessage =
  | { type: 'room:join'; roomCode: string; name: string }
  | {
      type: 'player:move';
      x: number;
      y: number;
      z: number;
      rotY: number;
      inBoat: boolean;
      boatId: string | null;
      health: number;
      posture?: PlayerPosture;
      isGhost?: boolean;
      isCaptured?: boolean;
    }
  | { type: 'boat:board'; boatId: string }
  | { type: 'boat:exit'; boatId: string; x: number; z: number; rotY: number }
  | { type: 'friend:rescue'; friendId: string }
  | { type: 'cage:rescue'; targetId: string }
  | { type: 'player:signal'; text: string }
  | { type: 'voice:status'; micOn: boolean }
  | { type: 'voice:signal'; targetId: string; signalType: VoiceSignalType; data: unknown }
  | { type: 'room:reset' };

export type ServerToClientMessage =
  | { type: 'room:welcome'; playerId: string; state: RoomStateSnapshot }
  | { type: 'player:joined'; player: RemotePlayerState }
  | { type: 'player:updated'; player: RemotePlayerState }
  | { type: 'player:left'; playerId: string }
  | { type: 'boat:updated'; boat: BoatState }
  | { type: 'friend:rescued'; friend: FriendStatus; rescuerName: string; victory: boolean; completedAt: number | null }
  | { type: 'cage:rescued'; targetId: string; rescuerName: string }
  | { type: 'player:signal'; message: ChatSignalMessage; playerId: string }
  | { type: 'voice:signal'; fromId: string; signalType: VoiceSignalType; data: unknown }
  | { type: 'room:reset'; state: RoomStateSnapshot }
  | { type: 'error'; message: string };
