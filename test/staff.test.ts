// SPDX-License-Identifier: AGPL-3.0-or-later
// Comptes du back-office : suspension, fin d'accès, fiche (nom, note), garde du dernier propriétaire actif.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dayKey } from '../src/lib/time';
import { e, http, resetData } from './helpers';

const env = e as unknown as Record<string, string | undefined>;
const count = async (sql: string, ...b: unknown[]) => (await e.DB.prepare(sql).bind(...b).first<{ n: number }>())!.n;
const row = (email: string) =>
  e.DB.prepare('SELECT role, name, note, disabled_at, access_until FROM staff WHERE email = ?1').bind(email).first<{
    role: string;
    name: string;
    note: string;
    disabled_at: string | null;
    access_until: string | null;
  }>();
/** Jour du site (AAAA-MM-JJ), décalé de n jours. */
const day = (n: number) => dayKey(new Date(Date.now() + n * 86400_000).toISOString(), 'Europe/Brussels');

/** Se connecte (en local) comme cet email ; crée la ligne d'équipe si un rôle est donné. */
async function loginAs(email: string, role?: 'owner' | 'manager' | 'scanner') {
  env.DEV_USER_EMAIL = email;
  if (role) await e.DB.prepare('INSERT OR REPLACE INTO staff (email, role) VALUES (?1, ?2)').bind(email, role).run();
}

beforeEach(async () => {
  await resetData();
  await loginAs('owner@swamp.test');
  await http('/admin'); // amorçage : le propriétaire d'amorçage devient owner
});
afterEach(() => {
  env.DEV_USER_EMAIL = 'owner@swamp.test';
  env.ENVIRONMENT = 'development';
  env.ACCESS_TEAM_DOMAIN = undefined;
  env.ACCESS_AUD = undefined;
});

describe('comptes du back-office', () => {
  it('seul le propriétaire gère les comptes', async () => {
    await loginAs('bob@swamp.test', 'manager');
    expect((await http('/admin/staff/status', { form: { email: 'owner@swamp.test', action: 'suspend' } })).status).toBe(403);
    expect((await http('/admin/staff/edit', { form: { email: 'owner@swamp.test', name: 'x' } })).status).toBe(403);
    expect((await row('owner@swamp.test'))!.disabled_at).toBeNull();
  });

  it('suspendre bloque la connexion sans rien effacer ; rétablir la rend', async () => {
    await loginAs('bob@swamp.test', 'manager');
    expect((await http('/admin')).status).toBe(200);

    await loginAs('owner@swamp.test');
    expect((await http('/admin/staff/status', { form: { email: 'bob@swamp.test', action: 'suspend' } })).status).toBe(303);
    expect((await row('bob@swamp.test'))!.disabled_at).not.toBeNull();
    expect(await count("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'staff.suspend' AND entity_id = 'bob@swamp.test'")).toBe(1);

    await loginAs('bob@swamp.test');
    const denied = await http('/admin');
    expect(denied.status).toBe(403);
    expect(await denied.text()).toContain('suspendu');

    await loginAs('owner@swamp.test');
    await http('/admin/staff/status', { form: { email: 'bob@swamp.test', action: 'reactivate' } });
    expect((await row('bob@swamp.test'))!.disabled_at).toBeNull();
    await loginAs('bob@swamp.test');
    expect((await http('/admin')).status).toBe(200);
  });

  it('fin d’accès : le jour inclus reste ouvert, le lendemain refuse', async () => {
    await loginAs('bob@swamp.test', 'manager');
    await e.DB.prepare('UPDATE staff SET access_until = ?2 WHERE email = ?1').bind('bob@swamp.test', day(-2)).run();
    const ended = await http('/admin');
    expect(ended.status).toBe(403);
    expect(await ended.text()).toContain('a pris fin');

    await e.DB.prepare('UPDATE staff SET access_until = ?2 WHERE email = ?1').bind('bob@swamp.test', day(0)).run();
    expect((await http('/admin')).status).toBe(200);
  });

  it('la fiche (nom, note, fin d’accès) se modifie ; date passée, invalide ou effacement', async () => {
    await loginAs('bob@swamp.test', 'manager');
    await loginAs('owner@swamp.test');
    const edit = (access_until: string) =>
      http('/admin/staff/edit', { form: { email: 'bob@swamp.test', name: 'Régisseur Test', note: 'Régie', access_until } });

    expect((await edit(day(10))).status).toBe(303);
    expect(await row('bob@swamp.test')).toMatchObject({ name: 'Régisseur Test', note: 'Régie', access_until: day(10) });

    await edit(day(-1)); // déjà passée : refusée
    await edit('2026-02-30'); // n'existe pas : refusée
    await edit('demain'); // pas une date : refusée
    expect((await row('bob@swamp.test'))!.access_until).toBe(day(10));
    expect(await count("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'staff.edit'")).toBe(1);

    await edit(''); // vide = sans limite
    expect((await row('bob@swamp.test'))!.access_until).toBeNull();
  });

  it('on ne peut ni se suspendre, ni limiter son propre accès', async () => {
    await http('/admin/staff/status', { form: { email: 'owner@swamp.test', action: 'suspend' } });
    expect((await row('owner@swamp.test'))!.disabled_at).toBeNull();
    await http('/admin/staff/edit', { form: { email: 'owner@swamp.test', name: '', note: '', access_until: day(30) } });
    expect((await row('owner@swamp.test'))!.access_until).toBeNull();
    await http('/admin/staff', { form: { email: 'owner@swamp.test', role: 'owner', access_until: day(30) } });
    expect((await row('owner@swamp.test'))!.access_until).toBeNull();
  });

  it('le dernier propriétaire actif ne peut pas se rétrograder ; un propriétaire suspendu ne compte pas', async () => {
    await e.DB.prepare("INSERT INTO staff (email, role, disabled_at) VALUES ('autre@swamp.test', 'owner', ?1)").bind(new Date().toISOString()).run();
    await http('/admin/staff/role', { form: { email: 'owner@swamp.test', role: 'scanner' } });
    expect((await row('owner@swamp.test'))!.role).toBe('owner');

    await e.DB.prepare("UPDATE staff SET disabled_at = NULL WHERE email = 'autre@swamp.test'").run();
    await http('/admin/staff/role', { form: { email: 'owner@swamp.test', role: 'scanner' } });
    expect((await row('owner@swamp.test'))!.role).toBe('scanner');
  });

  it('ajouter une personne suspendue la rétablit ; ajout avec fin passée refusé ; statuts affichés', async () => {
    await loginAs('bob@swamp.test', 'manager');
    await loginAs('owner@swamp.test');
    await http('/admin/staff/status', { form: { email: 'bob@swamp.test', action: 'suspend' } });
    await http('/admin/staff', { form: { email: 'bob@swamp.test', role: 'scanner', name: 'Bob', note: '', access_until: '' } });
    expect(await row('bob@swamp.test')).toMatchObject({ role: 'scanner', name: 'Bob', disabled_at: null });

    await http('/admin/staff', { form: { email: 'nouveau@swamp.test', role: 'manager', access_until: day(-1) } });
    expect(await row('nouveau@swamp.test')).toBeNull();

    await e.DB.prepare("INSERT INTO staff (email, role, access_until) VALUES ('fin@swamp.test', 'manager', ?1)").bind(day(-3)).run();
    const page = await (await http('/admin/staff')).text();
    expect(page).toContain('Expiré');
    expect(page).toContain('Actif');
    expect(page).toContain('Bob');
  });
});
