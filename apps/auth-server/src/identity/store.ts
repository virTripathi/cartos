import { randomCode, randomId } from './crypto'

export type UserRole = 'owner' | 'admin' | 'member' | 'viewer'

export type Organization = {
  id: string
  name: string
  createdAt: number
}

export type Workspace = {
  id: string
  orgId: string
  name: string
  createdAt: number
}

export type UserRecord = {
  id: string
  email: string
  passwordHash: string
  firstName: string
  lastName: string
  role: UserRole
  orgId: string
  workspaceId: string
  emailVerified: boolean
  twoFactorEnabled: boolean
  twoFactorSecret?: string
  backupCodes: string[]
  createdAt: number
  updatedAt: number
  googleSub?: string
}

export type SessionRecord = {
  id: string
  userId: string
  clientId: string
  deviceName: string
  ipAddress: string
  userAgent: string
  createdAt: number
  lastSeenAt: number
  revokedAt?: number
}

export type RefreshTokenRecord = {
  id: string
  tokenId: string
  sessionId: string
  userId: string
  clientId: string
  scopes: string[]
  audience: string
  expiresAt: number
  issuedAt: number
  usedAt?: number
  revokedAt?: number
}

export type VerificationTokenRecord = {
  token: string
  userId: string
  purpose: 'verify_email' | 'password_reset'
  expiresAt: number
}

export class IdentityStore {
  private readonly usersById = new Map<string, UserRecord>()
  private readonly usersByEmail = new Map<string, string>()
  private readonly usersByGoogleSub = new Map<string, string>()
  private readonly orgsById = new Map<string, Organization>()
  private readonly workspacesById = new Map<string, Workspace>()
  private readonly sessionsById = new Map<string, SessionRecord>()
  private readonly sessionsByUser = new Map<string, Set<string>>()
  private readonly refreshById = new Map<string, RefreshTokenRecord>()
  private readonly refreshByTokenId = new Map<string, string>()
  private readonly verificationTokens = new Map<string, VerificationTokenRecord>()

  createUser(input: {
    email: string
    passwordHash: string
    firstName: string
    lastName: string
    orgName?: string
    workspaceName?: string
    role?: UserRole
  }): UserRecord {
    const email = input.email.trim().toLowerCase()
    if (this.usersByEmail.has(email)) {
      throw new Error('email already exists')
    }

    const now = Date.now()
    const org = this.createOrganization(input.orgName ?? `${input.firstName}'s organization`)
    const workspace = this.createWorkspace(org.id, input.workspaceName ?? 'Default workspace')
    const user: UserRecord = {
      id: randomId('usr'),
      email,
      passwordHash: input.passwordHash,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      role: input.role ?? 'owner',
      orgId: org.id,
      workspaceId: workspace.id,
      emailVerified: false,
      twoFactorEnabled: false,
      backupCodes: [],
      createdAt: now,
      updatedAt: now,
    }
    this.usersById.set(user.id, user)
    this.usersByEmail.set(user.email, user.id)
    return user
  }

  createOrganization(name: string): Organization {
    const now = Date.now()
    const org: Organization = { id: randomId('org'), name: name.trim(), createdAt: now }
    this.orgsById.set(org.id, org)
    return org
  }

  createWorkspace(orgId: string, name: string): Workspace {
    const now = Date.now()
    const workspace: Workspace = {
      id: randomId('wsp'),
      orgId,
      name: name.trim(),
      createdAt: now,
    }
    this.workspacesById.set(workspace.id, workspace)
    return workspace
  }

  findUserByEmail(email: string): UserRecord | undefined {
    const id = this.usersByEmail.get(email.trim().toLowerCase())
    if (!id) return undefined
    return this.usersById.get(id)
  }

  findUserByGoogleSub(googleSub: string): UserRecord | undefined {
    const id = this.usersByGoogleSub.get(googleSub)
    if (!id) return undefined
    return this.usersById.get(id)
  }

  getUserById(userId: string): UserRecord | undefined {
    return this.usersById.get(userId)
  }

  markEmailVerified(userId: string): void {
    const user = this.usersById.get(userId)
    if (!user) return
    user.emailVerified = true
    user.updatedAt = Date.now()
    this.usersById.set(user.id, user)
  }

  updatePassword(userId: string, passwordHash: string): void {
    const user = this.usersById.get(userId)
    if (!user) return
    user.passwordHash = passwordHash
    user.updatedAt = Date.now()
    this.usersById.set(user.id, user)
  }

  setTwoFactorSecret(userId: string, secret: string): void {
    const user = this.usersById.get(userId)
    if (!user) return
    user.twoFactorSecret = secret
    user.updatedAt = Date.now()
    this.usersById.set(user.id, user)
  }

  setTwoFactorEnabled(userId: string, enabled: boolean): void {
    const user = this.usersById.get(userId)
    if (!user) return
    user.twoFactorEnabled = enabled
    if (!enabled) user.twoFactorSecret = undefined
    user.updatedAt = Date.now()
    this.usersById.set(user.id, user)
  }

  rotateBackupCodes(userId: string): string[] {
    const user = this.usersById.get(userId)
    if (!user) return []
    const backupCodes = Array.from({ length: 8 }, () => randomCode(8))
    user.backupCodes = backupCodes
    user.updatedAt = Date.now()
    this.usersById.set(user.id, user)
    return backupCodes
  }

  consumeBackupCode(userId: string, code: string): boolean {
    const user = this.usersById.get(userId)
    if (!user) return false
    const normalized = code.trim()
    const next = user.backupCodes.filter((item) => item !== normalized)
    if (next.length === user.backupCodes.length) {
      return false
    }
    user.backupCodes = next
    user.updatedAt = Date.now()
    this.usersById.set(user.id, user)
    return true
  }

  linkGoogleIdentity(userId: string, googleSub: string): void {
    const user = this.usersById.get(userId)
    if (!user) return
    user.googleSub = googleSub
    user.updatedAt = Date.now()
    this.usersById.set(user.id, user)
    this.usersByGoogleSub.set(googleSub, userId)
  }

  createSession(input: {
    userId: string
    clientId: string
    deviceName: string
    ipAddress: string
    userAgent: string
  }): SessionRecord {
    const now = Date.now()
    const session: SessionRecord = {
      id: randomId('sid'),
      userId: input.userId,
      clientId: input.clientId,
      deviceName: input.deviceName,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      createdAt: now,
      lastSeenAt: now,
    }
    this.sessionsById.set(session.id, session)
    const ids = this.sessionsByUser.get(session.userId) ?? new Set<string>()
    ids.add(session.id)
    this.sessionsByUser.set(session.userId, ids)
    return session
  }

  touchSession(sessionId: string): void {
    const session = this.sessionsById.get(sessionId)
    if (!session || session.revokedAt) return
    session.lastSeenAt = Date.now()
    this.sessionsById.set(session.id, session)
  }

  listSessionsForUser(userId: string): SessionRecord[] {
    const ids = this.sessionsByUser.get(userId)
    if (!ids) return []
    return [...ids]
      .map((id) => this.sessionsById.get(id))
      .filter((item): item is SessionRecord => Boolean(item))
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
  }

  revokeSession(sessionId: string): void {
    const session = this.sessionsById.get(sessionId)
    if (!session || session.revokedAt) return
    session.revokedAt = Date.now()
    this.sessionsById.set(session.id, session)
    for (const refresh of this.refreshById.values()) {
      if (refresh.sessionId === sessionId && !refresh.revokedAt) {
        refresh.revokedAt = Date.now()
        this.refreshById.set(refresh.id, refresh)
      }
    }
  }

  revokeAllSessionsForUser(userId: string): void {
    for (const session of this.listSessionsForUser(userId)) {
      this.revokeSession(session.id)
    }
  }

  getSession(sessionId: string): SessionRecord | undefined {
    return this.sessionsById.get(sessionId)
  }

  createRefreshToken(input: {
    tokenId: string
    sessionId: string
    userId: string
    clientId: string
    scopes: string[]
    audience: string
    expiresAt: number
  }): RefreshTokenRecord {
    const now = Date.now()
    const refresh: RefreshTokenRecord = {
      id: randomId('rt'),
      tokenId: input.tokenId,
      sessionId: input.sessionId,
      userId: input.userId,
      clientId: input.clientId,
      scopes: input.scopes,
      audience: input.audience,
      expiresAt: input.expiresAt,
      issuedAt: now,
    }
    this.refreshById.set(refresh.id, refresh)
    this.refreshByTokenId.set(refresh.tokenId, refresh.id)
    return refresh
  }

  consumeRefreshToken(tokenId: string): RefreshTokenRecord | undefined {
    const refreshId = this.refreshByTokenId.get(tokenId)
    if (!refreshId) return undefined
    const refresh = this.refreshById.get(refreshId)
    if (!refresh || refresh.revokedAt || refresh.usedAt || refresh.expiresAt <= Date.now()) {
      return undefined
    }
    const session = this.sessionsById.get(refresh.sessionId)
    if (!session || session.revokedAt) {
      return undefined
    }
    refresh.usedAt = Date.now()
    this.refreshById.set(refresh.id, refresh)
    return refresh
  }

  revokeRefreshToken(tokenId: string): boolean {
    const refreshId = this.refreshByTokenId.get(tokenId)
    if (!refreshId) return false
    const refresh = this.refreshById.get(refreshId)
    if (!refresh) return false
    refresh.revokedAt = Date.now()
    this.refreshById.set(refresh.id, refresh)
    return true
  }

  createVerificationToken(input: { userId: string; purpose: VerificationTokenRecord['purpose']; ttlSec: number }): string {
    const token = randomId(input.purpose === 'verify_email' ? 'verify' : 'reset')
    this.verificationTokens.set(token, {
      token,
      userId: input.userId,
      purpose: input.purpose,
      expiresAt: Date.now() + input.ttlSec * 1000,
    })
    return token
  }

  consumeVerificationToken(token: string, purpose: VerificationTokenRecord['purpose']): VerificationTokenRecord | null {
    const item = this.verificationTokens.get(token)
    if (!item || item.purpose !== purpose) return null
    this.verificationTokens.delete(token)
    if (item.expiresAt < Date.now()) return null
    return item
  }

  hasUsers(): boolean {
    return this.usersById.size > 0
  }
}
