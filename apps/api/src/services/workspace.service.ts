import { db } from '../db';
import { sql } from 'kysely';
import { logger } from '../lib/logger';

const dbAny = db as any;

export type WorkspaceRole = 'owner' | 'admin' | 'member' | 'viewer';

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  settings: Record<string, unknown>;
  maxInvoices: number;
  maxStorageMb: number;
  features: Record<string, boolean>;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  invitedBy: string | null;
  invitedAt: Date;
  acceptedAt: Date | null;
  createdAt: Date;
}

export interface CreateWorkspaceInput {
  name: string;
  ownerId: string;
  slug?: string;
}

function generateSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 50);
  
  const random = Math.random().toString(36).substring(2, 8);
  return `${base}-${random}`;
}

export async function createWorkspace(input: CreateWorkspaceInput): Promise<Workspace> {
  const slug = input.slug || generateSlug(input.name);

  const [workspace] = await dbAny
    .insertInto('workspaces')
    .values({
      name: input.name,
      slug,
      owner_id: input.ownerId,
    })
    .returningAll()
    .execute();

  await dbAny
    .insertInto('workspace_members')
    .values({
      workspace_id: workspace.id,
      user_id: input.ownerId,
      role: 'owner',
      accepted_at: new Date(),
    })
    .execute();

  logger.info('Workspace created', {
    workspaceId: workspace.id,
    userId: input.ownerId,
  });

  return mapWorkspace(workspace);
}

export async function getWorkspace(workspaceId: string): Promise<Workspace | null> {
  const workspace = await dbAny
    .selectFrom('workspaces')
    .where('id', '=', workspaceId)
    .selectAll()
    .executeTakeFirst();

  if (!workspace) return null;
  return mapWorkspace(workspace);
}

export async function getWorkspaceBySlug(slug: string): Promise<Workspace | null> {
  const workspace = await dbAny
    .selectFrom('workspaces')
    .where('slug', '=', slug)
    .selectAll()
    .executeTakeFirst();

  if (!workspace) return null;
  return mapWorkspace(workspace);
}

export async function getUserWorkspaces(userId: string): Promise<Array<Workspace & { role: WorkspaceRole }>> {
  const memberships = await dbAny
    .selectFrom('workspace_members')
    .innerJoin('workspaces', 'workspaces.id', 'workspace_members.workspace_id')
    .where('workspace_members.user_id', '=', userId)
    .where('workspace_members.accepted_at', 'is not', null)
    .select([
      'workspaces.id',
      'workspaces.name',
      'workspaces.slug',
      'workspaces.owner_id',
      'workspaces.settings',
      'workspaces.max_invoices',
      'workspaces.max_storage_mb',
      'workspaces.features',
      'workspaces.created_at',
      'workspaces.updated_at',
      'workspace_members.role',
    ])
    .execute();

  return memberships.map((m: any) => ({
    ...mapWorkspace(m),
    role: m.role as WorkspaceRole,
  }));
}

export async function updateWorkspace(
  workspaceId: string,
  updates: Partial<Pick<Workspace, 'name' | 'settings' | 'features'>>
): Promise<Workspace | null> {
  const updateData: Record<string, unknown> = {
    updated_at: new Date(),
  };

  if (updates.name !== undefined) {
    updateData.name = updates.name;
  }
  if (updates.settings !== undefined) {
    updateData.settings = JSON.stringify(updates.settings);
  }
  if (updates.features !== undefined) {
    updateData.features = JSON.stringify(updates.features);
  }

  const [workspace] = await dbAny
    .updateTable('workspaces')
    .set(updateData)
    .where('id', '=', workspaceId)
    .returningAll()
    .execute();

  if (!workspace) return null;
  return mapWorkspace(workspace);
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  await dbAny.deleteFrom('workspaces').where('id', '=', workspaceId).execute();
  
  logger.info('Workspace deleted', { workspaceId });
}

export async function addMember(
  workspaceId: string,
  userId: string,
  role: WorkspaceRole,
  invitedBy: string
): Promise<WorkspaceMember> {
  const [member] = await dbAny
    .insertInto('workspace_members')
    .values({
      workspace_id: workspaceId,
      user_id: userId,
      role,
      invited_by: invitedBy,
      accepted_at: new Date(),
    })
    .returningAll()
    .execute();

  logger.info('Member added to workspace', {
    workspaceId,
    userId,
    role,
  });

  return mapMember(member);
}

export async function updateMemberRole(
  workspaceId: string,
  userId: string,
  role: WorkspaceRole
): Promise<WorkspaceMember | null> {
  const [member] = await dbAny
    .updateTable('workspace_members')
    .set({ role })
    .where('workspace_id', '=', workspaceId)
    .where('user_id', '=', userId)
    .returningAll()
    .execute();

  if (!member) return null;
  return mapMember(member);
}

export async function removeMember(workspaceId: string, userId: string): Promise<void> {
  await dbAny
    .deleteFrom('workspace_members')
    .where('workspace_id', '=', workspaceId)
    .where('user_id', '=', userId)
    .execute();

  logger.info('Member removed from workspace', {
    workspaceId,
    userId,
  });
}

export async function getWorkspaceMembers(workspaceId: string): Promise<Array<{
  member: WorkspaceMember;
  user: { id: string; email: string; name: string | null };
}>> {
  const members = await dbAny
    .selectFrom('workspace_members')
    .innerJoin('users', 'users.id', 'workspace_members.user_id')
    .where('workspace_members.workspace_id', '=', workspaceId)
    .select([
      'workspace_members.id',
      'workspace_members.workspace_id',
      'workspace_members.user_id',
      'workspace_members.role',
      'workspace_members.invited_by',
      'workspace_members.invited_at',
      'workspace_members.accepted_at',
      'workspace_members.created_at',
      'users.email',
      'users.name',
    ])
    .execute();

  return members.map((m: any) => ({
    member: mapMember(m),
    user: {
      id: m.user_id,
      email: m.email,
      name: m.name,
    },
  }));
}

export async function getUserRole(
  workspaceId: string,
  userId: string
): Promise<WorkspaceRole | null> {
  const member = await dbAny
    .selectFrom('workspace_members')
    .where('workspace_id', '=', workspaceId)
    .where('user_id', '=', userId)
    .where('accepted_at', 'is not', null)
    .select('role')
    .executeTakeFirst();

  return member ? (member.role as WorkspaceRole) : null;
}

export async function isWorkspaceAdmin(workspaceId: string, userId: string): Promise<boolean> {
  const role = await getUserRole(workspaceId, userId);
  return role === 'owner' || role === 'admin';
}

export async function canAccessWorkspace(workspaceId: string, userId: string): Promise<boolean> {
  const role = await getUserRole(workspaceId, userId);
  return role !== null;
}

function generateInviteToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function createInvitation(
  workspaceId: string,
  email: string,
  role: WorkspaceRole,
  invitedBy: string,
  expiresInDays: number = 7
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateInviteToken();
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

  await dbAny
    .insertInto('workspace_invitations')
    .values({
      workspace_id: workspaceId,
      email: email.toLowerCase().trim(),
      role,
      token,
      invited_by: invitedBy,
      expires_at: expiresAt,
    })
    .execute();

  logger.info('Workspace invitation created', {
    workspaceId,
    email,
    role,
  });

  return { token, expiresAt };
}

export async function acceptInvitation(token: string, userId: string): Promise<{
  workspaceId: string;
  role: WorkspaceRole;
} | null> {
  const invitation = await dbAny
    .selectFrom('workspace_invitations')
    .where('token', '=', token)
    .where('expires_at', '>', new Date())
    .where('accepted_at', 'is', null)
    .selectAll()
    .executeTakeFirst();

  if (!invitation) return null;

  await dbAny
    .updateTable('workspace_invitations')
    .set({ accepted_at: new Date() })
    .where('id', '=', invitation.id)
    .execute();

  await addMember(
    invitation.workspace_id,
    userId,
    invitation.role as WorkspaceRole,
    invitation.invited_by
  );

  return {
    workspaceId: invitation.workspace_id,
    role: invitation.role as WorkspaceRole,
  };
}

function mapWorkspace(row: Record<string, unknown>): Workspace {
  return {
    id: row.id as string,
    name: row.name as string,
    slug: row.slug as string,
    ownerId: row.owner_id as string,
    settings: typeof row.settings === 'string' ? JSON.parse(row.settings) : (row.settings as Record<string, unknown>) || {},
    maxInvoices: row.max_invoices as number,
    maxStorageMb: row.max_storage_mb as number,
    features: typeof row.features === 'string' ? JSON.parse(row.features) : (row.features as Record<string, boolean>) || {},
    createdAt: new Date(row.created_at as string),
    updatedAt: new Date(row.updated_at as string),
  };
}

function mapMember(row: Record<string, unknown>): WorkspaceMember {
  return {
    id: row.id as string,
    workspaceId: row.workspace_id as string,
    userId: row.user_id as string,
    role: row.role as WorkspaceRole,
    invitedBy: row.invited_by as string | null,
    invitedAt: new Date(row.invited_at as string),
    acceptedAt: row.accepted_at ? new Date(row.accepted_at as string) : null,
    createdAt: new Date(row.created_at as string),
  };
}