export interface RunDevMember {
  ticketId: string;
  name: string;
  email: string;
  isLaptopBringer: boolean;
}

export interface RunDevSquad {
  squadId: string;
  teamCode: string;
  teamName: string;
  eventId: string;
  members: RunDevMember[];
  attended: boolean;
  checkedInAt?: string;
  createdAt: string;
}

export interface RunDevTicketLookup {
  success: true;
  squad: Pick<RunDevSquad, "squadId" | "teamCode" | "teamName" | "attended"> & {
    members: Pick<RunDevMember, "name" | "isLaptopBringer">[];
  };
  member: Pick<RunDevMember, "name" | "ticketId">;
}

export interface RunDevSession {
  teamCode: string;
  teamName: string;
  eventId: string;
  startedAt: string;
  finishedAt?: string;
  penaltySeconds: number;
  currentRound: 1 | 2 | 3 | 4;
  round1StartedAt?: string;
  round1Url?: string;
  round1SubmittedAt?: string;
  round2StartedAt?: string;
  round2Notes?: string;
  round2SubmittedAt?: string;
  round3StartedAt?: string;
  round3LiveUrl?: string;
  round3HttpOk?: boolean;
  round3SubmittedAt?: string;
  round4StartedAt?: string;
  round4Score?: number;
  round4Passed?: boolean;
  round4Attempts?: number;
  lockUntil?: number; // Unix timestamp ms
  verifiedBy?: string;
  verifiedAt?: string;
}

export interface RunDevQuizQuestionPublic {
  id: string;
  question: string;
  options: string[];
  topic: string;
}
