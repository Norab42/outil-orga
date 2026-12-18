import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { ouvrirBase, schemaDeVersion } from '../src/storage/db';

describe('migration de la base', () => {
  it('14. une base version 1 (compta seule) s\'ouvre en dernière version ; la compta est intacte', async () => {
    const nom = 'test-migration';
    // Base telle qu'elle existe sur le téléphone avant ce module.
    const ancienne = new Dexie(nom);
    ancienne.version(1).stores(schemaDeVersion(1));
    await ancienne.open();
    await ancienne.table('compta_operations').add({ id: 'op1', date: '2026-10-29', posteId: null, montant: 1250, note: 'pain' });
    await ancienne.table('compta_postes').add({ id: 'p1', libelle: 'COURSES' });
    await ancienne.table('app_reglages').put({ cle: 'demarre', valeur: true });
    ancienne.close();

    const base = ouvrirBase(nom);
    await base.open();
    expect(base.verno).toBe(3);
    expect(await base.table('compta_operations').toArray()).toEqual([
      { id: 'op1', date: '2026-10-29', posteId: null, montant: 1250, note: 'pain' },
    ]);
    expect(await base.table('compta_postes').count()).toBe(1);
    expect(await base.table('app_reglages').get('demarre')).toEqual({ cle: 'demarre', valeur: true });
    for (const t of ['projets_projets', 'projets_taches', 'projets_focus', 'projets_proposesClaude', 'projets_retoursClaude']) {
      expect(await base.table(t).count(), t).toBe(0);
    }
    await base.table('projets_taches').add({ id: 't1', projetId: null, parentTacheId: null, statut: 'a_faire', echeance: null });
    expect(await base.table('projets_taches').where('statut').equals('a_faire').count()).toBe(1);
    base.close();
  });

  it('13. une base version 2 avec des opérations passe en version 3 : rien ne change, les virements arrivent vides', async () => {
    const nom = 'test-migration-v3';
    const ancienne = new Dexie(nom);
    ancienne.version(1).stores(schemaDeVersion(1));
    ancienne.version(2).stores(schemaDeVersion(2));
    await ancienne.open();
    expect(ancienne.tables.map((t) => t.name)).not.toContain('compta_virements');
    const ops = [
      { id: 'op1', date: '2026-11-03', posteId: 'p1', montant: 1250, note: '', creeLe: '2026-11-03T10:00:00.000Z' },
      { id: 'op2', date: '2026-11-04', posteId: null, montant: 990, note: 'pain', creeLe: '2026-11-04T10:00:00.000Z' },
    ];
    await ancienne.table('compta_operations').bulkAdd(ops);
    await ancienne.table('projets_taches').add({ id: 't1', projetId: null, parentTacheId: null, statut: 'a_faire', echeance: null });
    ancienne.close();

    const base = ouvrirBase(nom);
    await base.open();
    expect(base.verno).toBe(3);
    // Les opérations sont identiques : sans compte précisé, elles sont sur le compte courant.
    expect(await base.table('compta_operations').toArray()).toEqual(ops);
    expect(await base.table('projets_taches').count()).toBe(1);
    expect(await base.table('compta_virements').count()).toBe(0);
    await base.table('compta_virements').add({ id: 'v1', date: '2026-11-05', montant: 100, deCompteId: 'a', versCompteId: 'b', note: '', creeLe: '' });
    expect(await base.table('compta_virements').where('date').equals('2026-11-05').count()).toBe(1);
    base.close();
  });
});
