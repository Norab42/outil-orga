import { repartir, somme, type Cents } from '../money';
import {
  ajouterMois, aujourdhui as dateDuJour, comparerMois, dateEcheance, ecartJours, moisDeDate, plageMois,
  type DateISO, type MoisId,
} from '../dates';
import type {
  Compte, DonneesCompta, Nature, Operation, Pole, PosteModele, Revenu, RevenuModele,
} from './types';

// ————————————————————————————————————————————— Lignes du mois

export type EtatMois = 'aVenir' | 'enCours' | 'aClore' | 'clos';

export function etatMois(d: DonneesCompta, id: MoisId, aujourdhui: DateISO): EtatMois {
  if (d.clotures.some((c) => c.moisId === id)) return 'clos';
  const c = comparerMois(id, moisCourant(d, aujourdhui));
  return c > 0 ? 'aVenir' : c === 0 ? 'enCours' : 'aClore';
}

export function posteActif(p: PosteModele, id: MoisId): boolean {
  return comparerMois(p.debut, id) <= 0 && (p.fin == null || comparerMois(id, p.fin) <= 0);
}

/** Le jauge d'une enveloppe : vert sous 80 %, orange de 80 à 100 %, rouge au-delà. */
export type EtatJauge = 'ok' | 'attention' | 'depasse';

export interface LigneCalculee {
  poste: PosteModele;
  /** Prévu de ce mois (exception comprise). null = non renseigné. */
  prevu: Cents | null;
  /** Prévu du modèle, pour pouvoir « rétablir ». */
  prevuModele: Cents | null;
  corrige: boolean;
  /** Ligne présente seulement parce qu'il y a du réel dessus (poste retiré ou hors période). */
  horsPrevu: boolean;
  reel: Cents;
  nbOperations: number;
  /** réel − prévu (null si le prévu n'est pas renseigné). */
  ecart: Cents | null;
  /** Pour les enveloppes : prévu − réel cumulé. */
  restant: Cents | null;
  ratio: number | null;
  jauge: EtatJauge | null;
  /** Pour les charges et crédits : déjà payé ce mois-ci. */
  paye: boolean;
  /** Pas passé ce mois-ci, reporté au mois suivant. */
  reporte: boolean;
}

export function etatJauge(prevu: Cents | null, reel: Cents): { ratio: number | null; jauge: EtatJauge } {
  if (prevu == null || prevu <= 0) return { ratio: null, jauge: reel > 0 ? 'depasse' : 'ok' };
  const ratio = reel / prevu;
  return { ratio, jauge: ratio > 1 ? 'depasse' : ratio >= 0.8 ? 'attention' : 'ok' };
}

export function operationsDuMois(d: DonneesCompta, id: MoisId): Operation[] {
  return d.operations.filter((o) => moisDeDate(o.date) === id);
}

export function lignesDuMois(d: DonneesCompta, id: MoisId): LigneCalculee[] {
  const ops = operationsDuMois(d, id);
  const reelPar = new Map<string, { total: Cents; nb: number }>();
  for (const o of ops) {
    if (!o.posteId) continue;
    const r = reelPar.get(o.posteId) ?? { total: 0, nb: 0 };
    r.total += o.montant;
    r.nb += 1;
    reelPar.set(o.posteId, r);
  }
  const exceptions = new Map(d.exceptions.filter((e) => e.moisId === id).map((e) => [e.posteId, e]));
  const lignes: LigneCalculee[] = [];
  for (const p of [...d.postes].sort((a, b) => a.ordre - b.ordre)) {
    const ex = exceptions.get(p.id);
    const actif = posteActif(p, id) && !ex?.retire;
    const r = reelPar.get(p.id);
    if (!actif && !r) continue;
    const prevu = actif ? (ex ? ex.montant : p.montant) : null;
    const reel = r?.total ?? 0;
    const estEnveloppe = p.nature === 'enveloppe' || p.nature === 'horsCadre';
    const { ratio, jauge } = etatJauge(prevu, reel);
    lignes.push({
      poste: p,
      prevu,
      prevuModele: p.montant,
      corrige: actif && !!ex,
      horsPrevu: !actif,
      reel,
      nbOperations: r?.nb ?? 0,
      ecart: prevu == null ? null : reel - prevu,
      restant: estEnveloppe && prevu != null ? prevu - reel : null,
      ratio: estEnveloppe ? ratio : null,
      jauge: estEnveloppe ? jauge : null,
      paye: !estEnveloppe && (prevu != null && prevu > 0 ? reel >= prevu : reel > 0),
      reporte: actif && !!ex?.reporte,
    });
  }
  return lignes;
}

// ————————————————————————————————————————————— Revenus du mois

export interface RevenuCalcule extends Revenu {
  /** Revenu généré par un modèle, pas encore enregistré pour ce mois. */
  virtuel: boolean;
}

export function idRevenuVirtuel(modeleId: string, moisBudget: MoisId): string {
  return `${modeleId}@${moisBudget}`;
}

function revenuDuModele(m: RevenuModele, moisBudget: MoisId): RevenuCalcule | null {
  const ref = ajouterMois(moisBudget, -m.decalage);
  if (comparerMois(m.debut, ref) > 0 || (m.fin != null && comparerMois(ref, m.fin) > 0)) return null;
  return {
    id: idRevenuVirtuel(m.id, moisBudget),
    libelle: m.libelle, montant: m.montant, type: m.type,
    moisReference: ref, moisBudget, recu: false, modeleId: m.id, virtuel: true,
    compteId: m.compteId ?? null, recuLe: null,
  };
}

export function revenusDuMois(d: DonneesCompta, id: MoisId): RevenuCalcule[] {
  const enregistres = d.revenus.filter((r) => r.moisBudget === id);
  const remplaces = new Set(enregistres.map((r) => r.modeleId).filter(Boolean));
  const generes = d.revenusModeles
    .filter((m) => !remplaces.has(m.id))
    .map((m) => revenuDuModele(m, id))
    .filter((r): r is RevenuCalcule => r != null);
  return [...generes, ...enregistres.map((r) => ({ ...r, virtuel: false }))];
}

// ————————————————————————————————————————————— Résumé du mois

export interface ResumeMois {
  moisId: MoisId;
  etat: EtatMois;
  lignes: LigneCalculee[];
  revenus: RevenuCalcule[];
  revenusPrevus: Cents;
  revenusRecus: Cents;
  /** charges fixes + crédits + enveloppes (+ hors cadre s'il a un prévu). */
  depensesPrevues: Cents;
  depensesPrevuesPar: Record<Nature, Cents>;
  depensesReelles: Cents;
  nonClasse: Cents;
  horsCadre: Cents;
  /** revenus prévus − dépenses prévues ; null = mois non renseigné (≠ 0 €). */
  restePrevu: Cents | null;
  /** revenus reçus − opérations réelles ; null pour un mois à venir sans aucun réel. */
  resteReel: Cents | null;
}

export function resumeMois(d: DonneesCompta, id: MoisId, aujourdhui: DateISO): ResumeMois {
  const etat = etatMois(d, id, aujourdhui);
  const lignes = lignesDuMois(d, id);
  const revenus = revenusDuMois(d, id);
  const ops = operationsDuMois(d, id);

  const depensesPrevuesPar: Record<Nature, Cents> = { charge: 0, credit: 0, enveloppe: 0, horsCadre: 0 };
  for (const l of lignes) if (l.prevu != null) depensesPrevuesPar[l.poste.nature] += l.prevu;
  const depensesPrevues = somme(Object.values(depensesPrevuesPar));
  const revenusPrevus = somme(revenus.map((r) => r.montant));
  const revenusRecus = somme(revenus.filter((r) => r.recu).map((r) => r.montant));
  const depensesReelles = somme(ops.map((o) => o.montant));

  const prevuRenseigne =
    lignes.some((l) => l.prevu != null) || revenus.some((r) => r.montant != null);
  const reelRenseigne = ops.length > 0 || revenus.some((r) => r.recu);

  const posteHorsCadre = new Set(d.postes.filter((p) => p.nature === 'horsCadre').map((p) => p.id));
  return {
    moisId: id,
    etat,
    lignes,
    revenus,
    revenusPrevus,
    revenusRecus,
    depensesPrevues,
    depensesPrevuesPar,
    depensesReelles,
    nonClasse: somme(ops.filter((o) => !o.posteId).map((o) => o.montant)),
    horsCadre: somme(ops.filter((o) => o.posteId && posteHorsCadre.has(o.posteId)).map((o) => o.montant)),
    restePrevu: prevuRenseigne ? revenusPrevus - depensesPrevues : null,
    resteReel: etat === 'aVenir' && !reelRenseigne ? null : revenusRecus - depensesReelles,
  };
}

// ————————————————————————————————————————————— Reste à dépenser (accueil)

export interface ResteADepenser {
  /** Reste réel − prélèvements (charges et crédits) pas encore payés ce mois-ci. */
  montant: Cents;
  prelevementsAVenir: Cents;
  /** Revenus prévus mais pas encore reçus : ils ne sont pas comptés dans le montant. */
  aRecevoir: Cents;
}

/** Charges et crédits du mois pas encore payés (ce qui doit encore sortir du compte). */
export function prelevementsRestants(lignes: LigneCalculee[]): Cents {
  return somme(
    lignes
      .filter((l) => (l.poste.nature === 'charge' || l.poste.nature === 'credit') && l.prevu != null)
      .map((l) => Math.max((l.prevu as number) - l.reel, 0)),
  );
}

export function resteADepenser(r: ResumeMois): ResteADepenser {
  const prelevementsAVenir = prelevementsRestants(r.lignes);
  return {
    montant: (r.resteReel ?? 0) - prelevementsAVenir,
    prelevementsAVenir,
    aRecevoir: r.revenusPrevus - r.revenusRecus,
  };
}

// ————————————————————————————————————————————— Période et cumul

/**
 * Le mois que l'appli traite comme « ce mois-ci » : le mois du jour, mais jamais avant le premier mois
 * suivi (le 30 octobre, si le suivi commence en novembre, on est déjà en novembre).
 */
export function moisCourant(d: DonneesCompta, aujourdhui: DateISO): MoisId {
  const reel = moisDeDate(aujourdhui);
  const premier = premierMois(d, aujourdhui);
  return premier > reel ? premier : reel;
}

/** Premier mois connu : le plus ancien début de poste, revenu ou opération. */
export function premierMois(d: DonneesCompta, aujourdhui: DateISO): MoisId {
  const candidats = [
    ...d.postes.map((p) => p.debut),
    ...d.revenus.map((r) => r.moisBudget),
    ...d.revenusModeles.map((m) => ajouterMois(m.debut, m.decalage)),
    ...d.operations.map((o) => moisDeDate(o.date)),
  ];
  return candidats.length ? candidats.reduce((a, b) => (a < b ? a : b)) : moisDeDate(aujourdhui);
}

/**
 * Dernier mois à afficher : le dernier mois porteur de données, au moins 3 mois après aujourd'hui,
 * et au moins 9 mois après le premier (la période d'octobre à juin).
 */
export function dernierMois(d: DonneesCompta, aujourdhui: DateISO): MoisId {
  const candidats = [
    ajouterMois(moisDeDate(aujourdhui), 3),
    ajouterMois(premierMois(d, aujourdhui), 8),
    ...d.postes.map((p) => p.fin ?? p.debut),
    ...d.exceptions.map((e) => e.moisId),
    ...d.revenus.map((r) => r.moisBudget),
    ...d.operations.map((o) => moisDeDate(o.date)),
  ];
  return candidats.reduce((a, b) => (a > b ? a : b));
}

export interface LigneAnnee {
  resume: ResumeMois;
  cumulPrevu: Cents;
  cumulReel: Cents;
}

/**
 * Cumul sur la période : somme des restes de tous les mois affichés, sans exception.
 * Un mois non renseigné n'ajoute rien mais reste visible comme « non renseigné ».
 */
export function vueAnnee(d: DonneesCompta, debut: MoisId, fin: MoisId, aujourdhui: DateISO) {
  let cumulPrevu = 0;
  let cumulReel = 0;
  const lignes: LigneAnnee[] = plageMois(debut, fin).map((id) => {
    const resume = resumeMois(d, id, aujourdhui);
    cumulPrevu += resume.restePrevu ?? 0;
    cumulReel += resume.resteReel ?? 0;
    return { resume, cumulPrevu, cumulReel };
  });
  return {
    lignes,
    totalPrevu: cumulPrevu,
    totalReel: cumulReel,
    nonRenseignes: lignes.filter((l) => l.resume.restePrevu == null).length,
  };
}

// ————————————————————————————————————————————— Échéances et alertes

export interface Echeance {
  poste: PosteModele;
  moisId: MoisId;
  date: DateISO;
  montant: Cents | null;
  enRetard: boolean;
  dansJours: number;
}

/** Charges et crédits pas encore payés : en retard dans le mois en cours, puis à venir sur `horizon` jours. */
export function prochainesEcheances(d: DonneesCompta, aujourdhui: DateISO, horizon = 31): Echeance[] {
  const mois = moisCourant(d, aujourdhui);
  const res: Echeance[] = [];
  for (const id of [mois, ajouterMois(mois, 1)]) {
    for (const l of lignesDuMois(d, id)) {
      if (l.poste.nature !== 'charge' && l.poste.nature !== 'credit') continue;
      if (l.horsPrevu || l.paye || l.reporte || l.poste.jour == null) continue;
      const date = dateEcheance(id, l.poste.jour);
      const dansJours = ecartJours(aujourdhui, date);
      if (dansJours > horizon) continue;
      res.push({ poste: l.poste, moisId: id, date, montant: l.prevu, enRetard: dansJours < 0, dansJours });
    }
  }
  return res.sort((a, b) => a.date.localeCompare(b.date));
}

// ————————————————————————————————————————————— Comptes

/** Le compte courant (celui des prélèvements), s'il y en a un. */
export function compteCourant(d: DonneesCompta): Compte | undefined {
  return d.comptes.find((c) => c.courant);
}

/**
 * Compte réellement visé par un `compteId` : null, absent ou inconnu = le compte courant.
 * Rend undefined s'il n'y a aucun compte courant.
 */
export function idCompte(d: DonneesCompta, compteId: string | null | undefined): string | undefined {
  if (compteId && d.comptes.some((c) => c.id === compteId)) return compteId;
  return compteCourant(d)?.id;
}

/** Les comptes qu'on peut choisir (les comptes archivés sont cachés), dans l'ordre de l'utilisateur. */
export function comptesActifs(d: DonneesCompta): Compte[] {
  return d.comptes.filter((c) => !c.archive).sort((a, b) => a.ordre - b.ordre);
}

/** Un compte a servi s'il porte des dépenses, des virements ou des revenus reçus : on l'archive au lieu de le supprimer. */
export function compteAServi(d: DonneesCompta, c: Compte): boolean {
  const vise = (x: string | null | undefined) => idCompte(d, x) === c.id;
  return (
    d.operations.some((o) => vise(o.compteId)) ||
    d.virements.some((v) => v.deCompteId === c.id || v.versCompteId === c.id) ||
    d.revenus.some((r) => r.recu && vise(r.compteId))
  );
}

/**
 * Un mouvement fait-il partie de ce qui s'est passé depuis la mise à jour du solde ?
 * Jour après la mise à jour : oui. Même jour : oui s'il a été noté après (heure de la mise à jour connue) ;
 * pour un solde saisi avant la v2, sans heure, la règle reste « date strictement postérieure ».
 */
export function apresSolde(c: Compte, date: DateISO, horodatage: string | null | undefined, aujourdhui: DateISO): boolean {
  const depuis = c.dateSolde ?? aujourdhui;
  if (date !== depuis) return date > depuis;
  return !!(c.soldeSaisiLe && horodatage && horodatage > c.soldeSaisiLe);
}

export interface SituationCompte {
  compte: Compte;
  /** Solde saisi, moins les dépenses, plus les revenus reçus, plus ou moins les virements notés depuis. */
  solde: Cents;
  /** Ce qui a bougé depuis la mise à jour du solde (dépenses en positif). */
  depuisSolde: { depenses: Cents; revenus: Cents; virements: Cents };
  /** Découvert autorisé, en positif (0 = aucun). */
  decouvert: Cents;
  /** Ce qui peut encore sortir avant la limite du découvert ; négatif = déjà au-delà. */
  disponible: Cents;
  /** Prélèvements du mois en cours, sur ce compte, pas encore passés. */
  prelevementsAVenir: Cents;
  /** Solde une fois ces prélèvements passés (sans les revenus à venir). */
  soldeApres: Cents;
  disponibleApres: Cents;
}

/** Ancien nom, gardé pour les écrans qui ne regardent que le compte courant. */
export type SituationCourant = SituationCompte;

/** Les lignes du mois prélevées sur ce compte. */
function lignesDuCompte(d: DonneesCompta, lignes: LigneCalculee[], compteId: string): LigneCalculee[] {
  return lignes.filter((l) => idCompte(d, l.poste.compteId) === compteId);
}

/** Un compte tel qu'il est vraiment : solde estimé, découvert autorisé et ce qui va encore sortir. */
export function situationCompte(d: DonneesCompta, compteId: string, aujourdhui: DateISO): SituationCompte | null {
  const compte = d.comptes.find((c) => c.id === compteId);
  if (!compte || compte.solde == null) return null;
  const surCeCompte = (x: string | null | undefined) => idCompte(d, x) === compte.id;
  const depenses = somme(
    d.operations.filter((o) => surCeCompte(o.compteId) && apresSolde(compte, o.date, o.creeLe, aujourdhui)).map((o) => o.montant),
  );
  const revenus = somme(
    d.revenus
      .filter((r) => r.recu && r.recuLe && surCeCompte(r.compteId))
      .filter((r) => apresSolde(compte, dateDuJour(new Date(r.recuLe as string)), r.recuLe, aujourdhui))
      .map((r) => r.montant),
  );
  let virements = 0;
  for (const v of d.virements) {
    if (!apresSolde(compte, v.date, v.creeLe, aujourdhui)) continue;
    if (v.versCompteId === compte.id) virements += v.montant;
    if (v.deCompteId === compte.id) virements -= v.montant;
  }
  const solde = compte.solde - depenses + revenus + virements;
  const decouvert = compte.decouvertAutorise ?? 0;
  const prelevementsAVenir = prelevementsRestants(lignesDuCompte(d, lignesDuMois(d, moisCourant(d, aujourdhui)), compte.id));
  const soldeApres = solde - prelevementsAVenir;
  return {
    compte, solde, depuisSolde: { depenses, revenus, virements }, decouvert, disponible: solde + decouvert,
    prelevementsAVenir, soldeApres, disponibleApres: soldeApres + decouvert,
  };
}

/** Le compte courant tel qu'il est vraiment. */
export function situationCourant(d: DonneesCompta, aujourdhui: DateISO): SituationCompte | null {
  const c = compteCourant(d);
  return c ? situationCompte(d, c.id, aujourdhui) : null;
}

export interface ProjectionMois {
  moisId: MoisId;
  debut: Cents;
  revenus: Cents;
  depenses: Cents;
  fin: Cents;
}

/**
 * Solde prévisionnel d'un compte mois par mois, en partant de son solde estimé. Le mois en cours ne compte
 * que ce qui reste à venir (revenus pas encore reçus, prélèvements pas passés, budgets pas dépensés) ;
 * les mois suivants comptent tout le prévu. Seuls les postes et revenus rattachés à ce compte comptent ;
 * les virements futurs ne sont pas devinés.
 */
export function projectionCompte(
  d: DonneesCompta, compteId: string, jusqua: MoisId, aujourdhui: DateISO,
): ProjectionMois[] | null {
  const s = situationCompte(d, compteId, aujourdhui);
  if (!s) return null;
  const surCeCompte = (x: string | null | undefined) => idCompte(d, x) === compteId;
  const mois = moisCourant(d, aujourdhui);
  let solde = s.solde;
  return plageMois(mois, jusqua).map((id, i) => {
    const lignes = lignesDuCompte(d, lignesDuMois(d, id), compteId);
    const revenus = revenusDuMois(d, id).filter((r) => surCeCompte(r.compteId));
    let entrees: Cents;
    let sorties: Cents;
    if (i === 0) {
      entrees = somme(revenus.filter((r) => !r.recu).map((r) => r.montant));
      const enveloppesRestantes = somme(
        lignes
          .filter((l) => (l.poste.nature === 'enveloppe' || l.poste.nature === 'horsCadre') && !l.horsPrevu && l.restant != null)
          .map((l) => Math.max(l.restant as number, 0)),
      );
      sorties = s.prelevementsAVenir + enveloppesRestantes;
    } else {
      entrees = somme(revenus.map((r) => r.montant));
      sorties = somme(lignes.map((l) => l.prevu));
    }
    const p = { moisId: id, debut: solde, revenus: entrees, depenses: sorties, fin: solde + entrees - sorties };
    solde = p.fin;
    return p;
  });
}

/** Projection du compte courant. */
export function projectionCourant(d: DonneesCompta, jusqua: MoisId, aujourdhui: DateISO): ProjectionMois[] | null {
  const c = compteCourant(d);
  return c ? projectionCompte(d, c.id, jusqua, aujourdhui) : null;
}

export interface AlerteSolde {
  compte: Compte;
  /** Première échéance que le solde ne couvre plus. */
  echeance: Echeance;
  besoin: Cents;
  solde: Cents;
  /** Solde + découvert autorisé. */
  disponible: Cents;
}

/**
 * Pour chaque compte qui a des échéances : alerte quand l'une d'elles approche (sous `jours` jours)
 * et que ce compte, découvert compris, ne suffit pas. Le compte courant d'abord.
 */
export function alertesSolde(d: DonneesCompta, aujourdhui: DateISO, jours = 7): AlerteSolde[] {
  const echeances = prochainesEcheances(d, aujourdhui, jours);
  const res: AlerteSolde[] = [];
  for (const c of [...d.comptes].sort((a, b) => Number(b.courant) - Number(a.courant) || a.ordre - b.ordre)) {
    const s = situationCompte(d, c.id, aujourdhui);
    if (!s) continue;
    let besoin = 0;
    for (const e of echeances.filter((x) => idCompte(d, x.poste.compteId) === c.id)) {
      besoin += e.montant ?? 0;
      if (besoin > s.disponible) {
        res.push({ compte: c, echeance: e, besoin, solde: s.solde, disponible: s.disponible });
        break;
      }
    }
  }
  return res;
}

/** L'alerte du compte courant seul. */
export function alerteSolde(d: DonneesCompta, aujourdhui: DateISO, jours = 7): AlerteSolde | null {
  return alertesSolde(d, aujourdhui, jours).find((a) => a.compte.courant) ?? null;
}

// ————————————————————————————————————————————— Reliquat des enveloppes

export interface PropositionReliquat {
  reliquat: Cents;
  /** Détail par enveloppe non exclue. */
  detail: { poste: PosteModele; restant: Cents }[];
  parts: { pole: Pole; montant: Cents }[];
  nonReparti: Cents;
  /** false tant que l'utilisateur n'a réglé aucun pourcentage : l'outil ne propose rien. */
  reglee: boolean;
}

export function proposerReliquat(resume: ResumeMois, poles: Pole[]): PropositionReliquat {
  const detail = resume.lignes
    .filter((l) => l.poste.nature === 'enveloppe' && !l.poste.exclusReliquat && !l.horsPrevu && l.restant != null)
    .map((l) => ({ poste: l.poste, restant: Math.max(l.restant ?? 0, 0) }));
  const reliquat = somme(detail.map((x) => x.restant));
  const tries = [...poles].sort((a, b) => a.ordre - b.ordre);
  const reglee = tries.some((p) => p.pourcent > 0);
  const { parts, nonReparti } = repartir(reglee ? reliquat : 0, tries.map((p) => p.pourcent));
  return {
    reliquat,
    detail,
    parts: tries.map((pole, i) => ({ pole, montant: parts[i] })),
    nonReparti: reglee ? nonReparti : reliquat,
    reglee,
  };
}

// ————————————————————————————————————————————— Petites victoires

export function enveloppesTenues(resume: ResumeMois): PosteModele[] {
  return resume.lignes
    .filter((l) => l.poste.nature === 'enveloppe' && l.prevu != null && l.prevu > 0 && l.reel <= l.prevu)
    .map((l) => l.poste);
}
