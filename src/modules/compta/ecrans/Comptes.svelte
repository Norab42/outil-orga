<script lang="ts">
  import EnTete from '../../../ui/kit/EnTete.svelte';
  import Carte from '../../../ui/kit/Carte.svelte';
  import Montant from '../../../ui/kit/Montant.svelte';
  import Bouton from '../../../ui/kit/Bouton.svelte';
  import Badge from '../../../ui/kit/Badge.svelte';
  import Feuille from '../../../ui/kit/Feuille.svelte';
  import Pastille from '../../../ui/kit/Pastille.svelte';
  import ChampMontant from '../../../ui/kit/ChampMontant.svelte';
  import { toast } from '../../../ui/kit/toast.svelte';
  import { etat } from '../../../app/etat.svelte';
  import * as act from '../actions';
  import { formatEuros, somme, type Cents } from '../../../core/money';
  import { dateLisible, ecartJours } from '../../../core/dates';
  import { comptesActifs, moisCourant, projectionCompte, situationCompte, type SituationCompte } from '../../../core/compta/calculs';
  import type { Compte, Pole, Virement } from '../../../core/compta/types';

  let d = $derived(etat.compta!);
  let actifs = $derived(comptesActifs(d));
  let archives = $derived(d.comptes.filter((c) => c.archive).sort((a, b) => a.ordre - b.ordre));
  let enCours = $derived(moisCourant(d, etat.aujourdhui));

  interface VueCompte {
    compte: Compte;
    s: SituationCompte | null;
    finDeMois: Cents | null;
  }
  let vues = $derived<VueCompte[]>(
    actifs.map((compte) => {
      const s = situationCompte(d, compte.id, etat.aujourdhui);
      const fin = s ? (projectionCompte(d, compte.id, enCours, etat.aujourdhui)?.at(-1)?.fin ?? null) : null;
      return { compte, s, finDeMois: fin };
    }),
  );
  let total = $derived(somme(vues.map((v) => v.s?.solde)));
  let nomDe = (id: string) => d.comptes.find((c) => c.id === id)?.nom ?? '(compte supprimé)';
  let virements = $derived([...d.virements].sort((a, b) => b.date.localeCompare(a.date) || b.creeLe.localeCompare(a.creeLe)).slice(0, 10));
  let poles = $derived([...d.poles].filter((p) => !p.estDette || p.soldeVirtuel).sort((a, b) => a.ordre - b.ordre));

  /** Ce qui a bougé depuis le solde saisi, en clair. */
  function depuis(s: SituationCompte): string {
    const m: string[] = [];
    if (s.depuisSolde.depenses) m.push(`−${formatEuros(s.depuisSolde.depenses)} de dépenses`);
    if (s.depuisSolde.revenus) m.push(`+${formatEuros(s.depuisSolde.revenus)} reçus`);
    if (s.depuisSolde.virements) m.push(`${s.depuisSolde.virements > 0 ? '+' : '−'}${formatEuros(Math.abs(s.depuisSolde.virements))} de virements`);
    return m.join(', ');
  }

  // ——— compte
  let edite = $state<Compte | null>(null);
  let ouvert = $state(false);
  let soldeConstate = $state<Cents | null>(null);
  let rendu = $state(0);
  function ouvrir(c: Compte | null) {
    edite = c
      ? { ...c, decouvertAutorise: c.decouvertAutorise ?? null }
      : { id: '', nom: '', solde: null, dateSolde: null, courant: false, decouvertAutorise: null, ordre: Math.max(0, ...d.comptes.map((x) => x.ordre)) + 1 };
    soldeConstate = c ? (situationCompte(d, c.id, etat.aujourdhui)?.solde ?? c.solde) : null;
    rendu++;
    ouvert = true;
  }
  let existant = $derived(edite?.id ? d.comptes.find((c) => c.id === edite!.id) : undefined);

  async function majSolde() {
    if (!existant) return;
    await act.mettreAJourSolde(existant, soldeConstate);
    ouvert = false;
    toast.afficher(`Solde de ${existant.nom} mis à jour`);
  }

  async function enregistrer(e: SubmitEvent) {
    e.preventDefault();
    if (!edite || !edite.nom.trim()) return;
    const snap = $state.snapshot(edite);
    const c: Compte = { ...snap, nom: snap.nom.trim(), id: snap.id || act.nouvelId() };
    const devientCourant = c.courant && !existant?.courant;
    if (!existant) {
      // Nouveau compte : le solde saisi est daté de maintenant.
      Object.assign(c, { solde: soldeConstate, dateSolde: soldeConstate == null ? null : etat.aujourdhui, soldeSaisiLe: soldeConstate == null ? null : new Date().toISOString() });
    }
    await act.sauver('comptes', { ...c, courant: existant?.courant ?? false });
    if (devientCourant) await act.definirCourant({ ...c, courant: false });
    ouvert = false;
  }

  async function retirer() {
    if (!existant) return;
    const c = existant;
    const { resultat, annuler } = await act.retirerCompte(c);
    ouvert = false;
    toast.afficher(resultat === 'archive' ? `${c.nom} archivé : son historique reste` : `${c.nom} supprimé`, { libelle: 'Annuler', faire: annuler });
  }

  // ——— virement
  let virement = $state<Virement | null>(null);
  let virementOuvert = $state(false);
  let vMontant = $state<Cents | null>(null);
  let vDe = $state('');
  let vVers = $state('');
  let vDate = $state('');
  let vNote = $state('');
  function ouvrirVirement(v: Virement | null) {
    virement = v;
    const courant = actifs.find((c) => c.courant) ?? actifs[0];
    vMontant = v?.montant ?? null;
    vDe = v?.deCompteId ?? courant?.id ?? '';
    vVers = v?.versCompteId ?? actifs.find((c) => c.id !== vDe)?.id ?? '';
    vDate = v?.date ?? etat.aujourdhui;
    vNote = v?.note ?? '';
    rendu++;
    virementOuvert = true;
  }
  /** Comptes proposés : les actifs, plus ceux du virement modifié s'ils sont archivés. */
  let choixVirement = $derived(d.comptes.filter((c) => !c.archive || c.id === virement?.deCompteId || c.id === virement?.versCompteId).sort((a, b) => a.ordre - b.ordre));
  let virementValide = $derived(vMontant != null && vMontant > 0 && !!vDe && !!vVers && vDe !== vVers && !!vDate && vDate <= etat.aujourdhui);

  async function enregistrerVirement(e: SubmitEvent) {
    e.preventDefault();
    if (!virementValide || vMontant == null) return;
    await act.enregistrerVirement({
      id: virement?.id, creeLe: virement?.creeLe,
      montant: vMontant, deCompteId: vDe, versCompteId: vVers, date: vDate, note: vNote.trim(),
    });
    virementOuvert = false;
    toast.afficher(`${formatEuros(vMontant)} · ${nomDe(vDe)} → ${nomDe(vVers)}`);
  }

  async function supprimerVirement() {
    if (!virement) return;
    const annuler = await act.supprimerVirement(virement);
    virementOuvert = false;
    toast.afficher('Virement supprimé', { libelle: 'Annuler', faire: annuler });
  }

  // ——— pôles (soldes virtuels)
  let pole = $state<Pole | null>(null);
  let poleOuvert = $state(false);
  async function enregistrerPole(e: SubmitEvent) {
    e.preventDefault();
    if (!pole) return;
    await act.sauver('poles', $state.snapshot(pole));
    poleOuvert = false;
  }
</script>

<EnTete surtitre="Mes comptes" titre="Soldes" />
<p class="doux intro">
  Saisis un solde quand tu le regardes. Ensuite, l'appli le fait suivre : dépenses, revenus reçus et virements notés depuis.
</p>

<Carte ton="primaire">
  <p class="etiquette">Total estimé des comptes renseignés</p>
  <Montant cents={total} taille="geant" colorer={false} />
</Carte>

<div class="actions">
  <Bouton variante="secondaire" icone="droite" onclick={() => ouvrirVirement(null)} disabled={actifs.length < 2}>Virement</Bouton>
  <Bouton variante="secondaire" icone="plus" onclick={() => ouvrir(null)}>Compte</Bouton>
</div>

<div class="pile liste">
  {#each vues as { compte: c, s, finDeMois } (c.id)}
    <Carte onclick={() => ouvrir(c)} label="Voir {c.nom}" ton={s && s.decouvert > 0 && s.disponible < 0 ? 'danger' : 'normal'}>
      <div class="ligne">
        <div class="espace">
          <strong>{c.nom}</strong>
          {#if c.courant}<Badge ton="primaire">courant</Badge>{/if}
        </div>
        <Montant cents={s?.solde ?? null} taille="grand" vide="—" />
      </div>
      {#if c.solde == null}
        <p class="petit doux">jamais renseigné · touche pour saisir le solde</p>
      {:else}
        <p class="petit doux">
          {#if s && depuis(s)}
            {formatEuros(c.solde)} saisis le {c.dateSolde ? dateLisible(c.dateSolde) : '—'}, puis {depuis(s)}
          {:else if c.dateSolde}
            mis à jour le {dateLisible(c.dateSolde)}
          {/if}
          {#if c.dateSolde && ecartJours(c.dateSolde, etat.aujourdhui) > 14}<span class="a-verifier"> · à vérifier</span>{/if}
        </p>
        {#if s && s.prelevementsAVenir > 0}
          <p class="petit">
            encore à payer ce mois-ci : {formatEuros(s.prelevementsAVenir)} · après : <Montant cents={s.soldeApres} taille="petit" />
          </p>
        {/if}
        {#if finDeMois != null && finDeMois !== s?.soldeApres}
          <p class="petit">fin du mois prévue : <Montant cents={finDeMois} taille="petit" /></p>
        {/if}
        {#if s && s.decouvert > 0}
          <p class="petit doux">
            découvert autorisé : −{formatEuros(s.decouvert)}
            {#if s.disponible < 0}<span class="hors">· dépassé de {formatEuros(-s.disponible)}</span>{/if}
          </p>
        {/if}
      {/if}
    </Carte>
  {/each}
</div>

{#if virements.length}
  <h2 class="section-titre">Derniers virements</h2>
  <Carte>
    {#each virements as v (v.id)}
      <button class="rangee" onclick={() => ouvrirVirement(v)}>
        <span class="espace">
          {nomDe(v.deCompteId)} → {nomDe(v.versCompteId)}
          <span class="petit doux bloc">{dateLisible(v.date)}{v.note ? ` · ${v.note}` : ''}</span>
        </span>
        <Montant cents={v.montant} colorer={false} />
      </button>
    {/each}
  </Carte>
{/if}

{#if archives.length}
  <details class="archives">
    <summary>Comptes archivés ({archives.length})</summary>
    <Carte>
      {#each archives as c (c.id)}
        <div class="rangee">
          <span class="espace">{c.nom}</span>
          <Bouton variante="secondaire" onclick={() => act.reactiverCompte(c)}>Réactiver</Bouton>
        </div>
      {/each}
    </Carte>
  </details>
{/if}

{#if poles.length}
  <h2 class="section-titre">Pôles du reliquat (soldes virtuels)</h2>
  <Carte>
    {#each poles as p (p.id)}
      <button
        class="rangee"
        onclick={() => {
          pole = { ...p };
          poleOuvert = true;
        }}
      >
        <span class="espace">{p.nom}</span>
        <Montant cents={p.soldeVirtuel} />
      </button>
    {/each}
  </Carte>
{/if}
<div style="height: 24px"></div>

<Feuille bind:ouvert titre={existant ? existant.nom : 'Nouveau compte'}>
  {#if edite}
    {#key rendu}
      {#if existant}
        <div class="pile bloc-solde">
          <ChampMontant bind:valeur={soldeConstate} libelle="Solde constaté maintenant (dans ton appli bancaire)" negatifAutorise />
          <Bouton pleine grand icone="ok" onclick={majSolde}>Mettre à jour le solde</Bouton>
          <p class="doux petit">Le champ est prérempli avec le solde estimé. Les mouvements notés à partir de maintenant s'y ajouteront.</p>
        </div>
      {/if}
      <form class="pile" onsubmit={enregistrer}>
        <label class="champ"><span>Nom</span><input bind:value={edite.nom} required /></label>
        {#if !existant}
          <ChampMontant bind:valeur={soldeConstate} libelle="Solde aujourd'hui (facultatif)" negatifAutorise />
        {/if}
        <ChampMontant bind:valeur={edite.decouvertAutorise} libelle="Découvert autorisé (ex. 400 pour −400 €)" />
        {#if existant?.courant}
          <p class="doux petit">C'est le compte courant : les postes et revenus sans compte précisé passent par lui.</p>
        {:else}
          <label class="case"><input type="checkbox" bind:checked={edite.courant} /> En faire le compte courant (celui des prélèvements)</label>
        {/if}
        <Bouton type="submit" variante={existant ? 'secondaire' : 'principal'} pleine grand>Enregistrer</Bouton>
        {#if existant && !existant.courant}
          <Bouton variante="danger" pleine icone="poubelle" onclick={retirer}>Retirer ce compte</Bouton>
          <p class="doux petit">S'il a déjà servi, il est archivé et son historique reste. Ses postes repassent sur le compte courant.</p>
        {/if}
      </form>
    {/key}
  {/if}
</Feuille>

<Feuille bind:ouvert={virementOuvert} titre={virement ? 'Virement' : 'Nouveau virement'}>
  {#key rendu}
    <form class="pile" onsubmit={enregistrerVirement}>
      <ChampMontant bind:valeur={vMontant} libelle="Montant" />
      <div class="champ">
        <span>De</span>
        <div class="pastilles" role="group" aria-label="Compte de départ">
          {#each choixVirement as c (c.id)}
            <Pastille choisie={vDe === c.id} onclick={() => { vDe = c.id; if (vVers === c.id) vVers = ''; }}>{c.nom}</Pastille>
          {/each}
        </div>
      </div>
      <div class="champ">
        <span>Vers</span>
        <div class="pastilles" role="group" aria-label="Compte d'arrivée">
          {#each choixVirement.filter((c) => c.id !== vDe) as c (c.id)}
            <Pastille choisie={vVers === c.id} onclick={() => (vVers = c.id)}>{c.nom}</Pastille>
          {/each}
        </div>
      </div>
      <label class="champ"><span>Date</span><input type="date" bind:value={vDate} max={etat.aujourdhui} required /></label>
      <label class="champ"><span>Note (facultatif)</span><input bind:value={vNote} maxlength="120" /></label>
      <p class="doux petit">Un virement ne change ni tes dépenses, ni tes revenus, ni le reste du mois.</p>
      <Bouton type="submit" pleine grand disabled={!virementValide}>{virement ? 'Enregistrer' : 'Valider'}</Bouton>
      {#if virement}
        <Bouton variante="danger" pleine icone="poubelle" onclick={supprimerVirement}>Supprimer</Bouton>
      {/if}
    </form>
  {/key}
</Feuille>

<Feuille bind:ouvert={poleOuvert} titre={pole?.nom ?? ''}>
  {#if pole}
    <form class="pile" onsubmit={enregistrerPole}>
      <p class="doux petit">Le solde virtuel grossit quand tu valides la répartition d'un reliquat. Corrige-le ici si tu as dépensé cet argent.</p>
      <ChampMontant bind:valeur={pole.soldeVirtuel} libelle="Solde virtuel" negatifAutorise />
      <Bouton type="submit" pleine grand>Enregistrer</Bouton>
    </form>
  {/if}
</Feuille>

<style>
  .intro {
    margin: 0 var(--esp-1) var(--esp-4);
    font-size: 0.9rem;
  }
  .etiquette {
    margin: 0 0 var(--esp-1);
    font-size: 0.85rem;
    font-weight: 650;
    opacity: 0.85;
  }
  .actions {
    display: flex;
    justify-content: center;
    gap: var(--esp-3);
    margin: var(--esp-4) 0 0;
  }
  .liste {
    margin-top: var(--esp-4);
  }
  .petit {
    font-size: 0.8rem;
    margin: 2px 0 0;
  }
  .bloc {
    display: block;
  }
  .hors,
  .a-verifier {
    color: var(--danger);
    font-weight: 650;
  }
  .a-verifier {
    color: var(--attention, var(--danger));
  }
  .bloc-solde {
    padding-bottom: var(--esp-4);
    margin-bottom: var(--esp-4);
    border-bottom: 1px solid var(--bordure);
  }
  .pastilles {
    display: flex;
    flex-wrap: wrap;
    gap: var(--esp-2);
  }
  .archives {
    margin-top: var(--esp-4);
  }
  .archives summary {
    min-height: 40px;
    display: flex;
    align-items: center;
    font-weight: 600;
    color: var(--texte-doux);
    cursor: pointer;
  }
  .rangee {
    display: flex;
    align-items: center;
    gap: var(--esp-3);
    width: 100%;
    min-height: 52px;
    border: 0;
    background: none;
    text-align: left;
    font-weight: 600;
  }
  .rangee + .rangee {
    border-top: 1px solid var(--bordure);
  }
</style>
