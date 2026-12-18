import { describe, expect, it } from 'vitest';
import {
  alerteSolde, alertesSolde, compteAServi, idCompte, projectionCompte, projectionCourant, resumeMois, situationCompte,
  situationCourant,
} from '../src/core/compta/calculs';
import { donneesVides, type Compte, type DonneesCompta } from '../src/core/compta/types';
import { lireSauvegarde, construireSauvegarde, operationsEnCsv } from '../src/core/sauvegarde';
import { casExcel, id, poste } from './fixtures';

const AUJ = '2026-11-08';
/** Mise à jour des soldes : le 8 novembre à 10 h (heure UTC, comme les horodatages de l'appli). */
const MAJ = '2026-11-08T10:00:00.000Z';

function compte(c: Partial<Compte> & Pick<Compte, 'id' | 'nom'>): Compte {
  return { solde: 0, dateSolde: '2026-11-08', soldeSaisiLe: MAJ, courant: false, ordre: 1, ...c };
}

/** Trois comptes : courant 1 000 €, jeux liquide 200 €, épargne 500 €. */
function avecComptes(d: DonneesCompta = donneesVides()): DonneesCompta {
  d.comptes.push(
    compte({ id: 'cc', nom: 'Compte courant', solde: 100000, courant: true, ordre: 0 }),
    compte({ id: 'liq', nom: 'Jeux liquide', solde: 20000 }),
    compte({ id: 'ep', nom: 'Épargne', solde: 50000, ordre: 2 }),
  );
  return d;
}

const op = (montant: number, compteId: string | null, date = '2026-11-09', creeLe = '2026-11-09T09:00:00.000Z') => ({
  id: id('o'), date, montant, note: '', posteId: null, creeLe, compteId,
});

describe('comptes raccordés', () => {
  it('9. une dépense sur « jeux liquide » ne touche pas le courant', () => {
    const d = avecComptes();
    d.operations.push(op(2000, 'liq'));
    expect(situationCompte(d, 'cc', '2026-11-09')!.solde).toBe(100000);
    expect(situationCompte(d, 'liq', '2026-11-09')!.solde).toBe(18000);
  });

  it('sans compte précisé (anciennes données), une dépense est sur le compte courant', () => {
    const d = avecComptes();
    const { compteId: _, ...ancienne } = op(2000, null);
    d.operations.push(ancienne);
    expect(situationCourant(d, '2026-11-09')!.solde).toBe(98000);
    expect(situationCompte(d, 'liq', '2026-11-09')!.solde).toBe(20000);
    expect(idCompte(d, 'compte-disparu')).toBe('cc');
  });

  it('10. un virement courant → épargne déplace l\'argent sans changer le reste du mois', () => {
    const d = avecComptes(casExcel());
    const avant = resumeMois(d, '2026-11', '2026-11-09');
    d.virements.push({ id: 'v1', date: '2026-11-09', montant: 10000, deCompteId: 'cc', versCompteId: 'ep', note: '', creeLe: '2026-11-09T08:00:00.000Z' });
    expect(situationCompte(d, 'cc', '2026-11-09')!.solde).toBe(90000);
    expect(situationCompte(d, 'ep', '2026-11-09')!.solde).toBe(60000);
    const apres = resumeMois(d, '2026-11', '2026-11-09');
    expect(apres.restePrevu).toBe(avant.restePrevu);
    expect(apres.resteReel).toBe(avant.resteReel);
  });

  it('même jour que la mise à jour du solde : compte seulement ce qui a été noté après', () => {
    const d = avecComptes();
    d.operations.push(op(1000, 'cc', '2026-11-08', '2026-11-08T08:00:00.000Z')); // le matin, déjà dans le solde
    d.operations.push(op(3000, 'cc', '2026-11-08', '2026-11-08T15:00:00.000Z')); // l'après-midi
    expect(situationCourant(d, AUJ)!.solde).toBe(97000);
  });

  it('solde saisi avant la v2 (sans heure) : la règle « jour strictement après » reste', () => {
    const d = avecComptes();
    delete d.comptes[0].soldeSaisiLe;
    d.operations.push(op(3000, 'cc', '2026-11-08', '2026-11-08T15:00:00.000Z'));
    d.operations.push(op(500, 'cc', '2026-11-09'));
    expect(situationCourant(d, '2026-11-09')!.solde).toBe(99500);
  });

  it('une dépense datée d\'avant la mise à jour du solde, notée après, est déjà dedans', () => {
    const d = avecComptes();
    d.operations.push(op(4000, 'cc', '2026-11-07', '2026-11-08T15:00:00.000Z'));
    expect(situationCourant(d, AUJ)!.solde).toBe(100000);
  });

  it('11. alerte nommant « jeux » quand son échéance ne passe pas, même si le courant est large', () => {
    const d = avecComptes();
    d.comptes.push(compte({ id: 'jeux', nom: 'Jeux', solde: 1000, ordre: 3 }));
    d.postes.push(poste({ libelle: 'Abonnement', nature: 'charge', montant: 3000, jour: 10, debut: '2026-11', compteId: 'jeux' }));
    const alertes = alertesSolde(d, AUJ, 7);
    expect(alertes.map((a) => a.compte.nom)).toEqual(['Jeux']);
    expect(alertes[0]).toMatchObject({ besoin: 3000, solde: 1000 });
    expect(alerteSolde(d, AUJ, 7)).toBeNull();
    expect(situationCourant(d, AUJ)!.prelevementsAVenir).toBe(0);
    expect(situationCompte(d, 'jeux', AUJ)!.prelevementsAVenir).toBe(3000);
  });

  it('la projection d\'un compte ne compte que ses postes et ses revenus', () => {
    const d = avecComptes(casExcel());
    // L'enveloppe 1 (150 €) est payée en liquide ; le salaire arrive sur le courant.
    const env1 = d.postes.find((p) => p.libelle === 'Enveloppe 1')!;
    env1.compteId = 'liq';
    const [novCc, decCc] = projectionCourant(d, '2026-12', AUJ)!;
    expect(novCc.depenses).toBe(119679 - 15000);
    expect(decCc).toMatchObject({ revenus: 95000, depenses: 119679 - 15000 });
    const [novLiq, decLiq] = projectionCompte(d, 'liq', '2026-12', AUJ)!;
    expect(novLiq).toMatchObject({ debut: 20000, revenus: 0, depenses: 15000 });
    expect(decLiq).toMatchObject({ revenus: 0, depenses: 15000, fin: 20000 - 30000 });
  });
});

describe('revenus reçus', () => {
  function avecSalaire() {
    const d = avecComptes(casExcel());
    return { d, salaire: () => d.revenus.find((r) => r.moisBudget === '2026-11') };
  }

  it('marqué reçu après la mise à jour du solde : ajouté une seule fois', () => {
    const { d } = avecSalaire();
    d.revenus.push({
      id: 'r-nov', libelle: 'Salaire', montant: 95000, type: 'salaire', moisReference: '2026-10', moisBudget: '2026-11',
      recu: true, modeleId: 'salaire', recuLe: '2026-11-09T07:00:00.000Z',
    });
    const s = situationCourant(d, '2026-11-09')!;
    expect(s.solde).toBe(195000);
    expect(s.depuisSolde.revenus).toBe(95000);
    // Il ne reste plus à venir dans la projection : pas de double compte.
    const [nov] = projectionCourant(d, '2026-11', '2026-11-09')!;
    expect(nov.debut).toBe(195000);
    expect(nov.revenus).toBe(0);
  });

  it('reçu sans date (avant la v2) ou « déjà dans mon solde » : pas ajouté', () => {
    const { d } = avecSalaire();
    d.revenus.push({
      id: 'r-nov', libelle: 'Salaire', montant: 95000, type: 'salaire', moisReference: '2026-10', moisBudget: '2026-11',
      recu: true, modeleId: 'salaire', recuLe: null,
    });
    expect(situationCourant(d, '2026-11-09')!.solde).toBe(100000);
  });

  it('reçu avant la mise à jour du solde : déjà dedans', () => {
    const { d } = avecSalaire();
    d.revenus.push({
      id: 'r-nov', libelle: 'Salaire', montant: 95000, type: 'salaire', moisReference: '2026-10', moisBudget: '2026-11',
      recu: true, modeleId: 'salaire', recuLe: '2026-11-08T09:00:00.000Z',
    });
    expect(situationCourant(d, '2026-11-09')!.solde).toBe(100000);
  });

  it('va sur le compte crédité', () => {
    const { d } = avecSalaire();
    d.revenus.push({
      id: 'r-v', libelle: 'Vente', montant: 4000, type: 'vente', moisReference: '2026-11', moisBudget: '2026-11',
      recu: true, modeleId: null, compteId: 'liq', recuLe: '2026-11-09T07:00:00.000Z',
    });
    expect(situationCompte(d, 'liq', '2026-11-09')!.solde).toBe(24000);
    expect(situationCourant(d, '2026-11-09')!.solde).toBe(100000);
  });
});

describe('compte qui a servi', () => {
  it('dépenses, virements ou revenus reçus : il a servi ; sinon non', () => {
    const d = avecComptes();
    const [cc, liq, ep] = d.comptes;
    expect(compteAServi(d, liq)).toBe(false);
    d.operations.push(op(100, 'liq'));
    expect(compteAServi(d, liq)).toBe(true);
    d.virements.push({ id: 'v', date: AUJ, montant: 1, deCompteId: 'cc', versCompteId: 'ep', note: '', creeLe: MAJ });
    expect(compteAServi(d, ep)).toBe(true);
    expect(compteAServi(d, cc)).toBe(true);
  });
});

describe('sauvegarde v3', () => {
  it('les virements et les comptes font l\'aller-retour ; le CSV donne le compte', () => {
    const d = avecComptes();
    d.operations.push(op(2000, 'liq'), op(500, null));
    d.virements.push({ id: 'v', date: AUJ, montant: 100, deCompteId: 'cc', versCompteId: 'ep', note: '', creeLe: MAJ });
    expect(lireSauvegarde(JSON.stringify(construireSauvegarde(d))).modules.compta).toEqual(d);
    const csv = operationsEnCsv(d);
    expect(csv).toContain(';Jeux liquide\r\n');
    expect(csv).toContain(';Compte courant\r\n');
  });

  it('une sauvegarde v2 (sans virements) se restaure, avec une liste vide', () => {
    const ancienne = { format: 'outil-orga', version: 2, exporteLe: '', modules: { compta: { ...donneesVides(), virements: undefined } } };
    expect(lireSauvegarde(JSON.stringify(ancienne)).modules.compta!.virements).toEqual([]);
  });

  it('une sauvegarde plus récente est refusée au lieu de perdre des données', () => {
    expect(() => lireSauvegarde(JSON.stringify({ format: 'outil-orga', version: 4, modules: {} }))).toThrow(/plus récente/);
  });
});
