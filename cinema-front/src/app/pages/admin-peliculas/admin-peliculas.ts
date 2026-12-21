import { Component, Injector, OnInit, afterNextRender, computed, inject, signal } from '@angular/core';

import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog';
import { MovieService } from '../../services/movie.service';
import { Subscription } from 'rxjs';
import { CLASSIFICATIONS, Movie, MovieImpact } from '../../models/movie.model';
import { MAX_GENRES, MAX_GENRE_LENGTH, SUGGESTED_GENRES, formatGenres } from '../../utils/genres';
import { extractErrorMessage } from '../../models/api-error.model';
import { PosterComponent } from '../../shared/poster/poster';
import { RowAction, RowActionsMenuComponent } from '../../shared/row-actions/row-actions-menu';
import { CompactViewport } from '../../shared/viewport/compact-viewport';
import { SearchBoxComponent } from '../../shared/search-box/search-box';
import { buildSearchIndex, searchIndex } from '../../utils/movie-search';

@Component({
  selector: 'app-admin-peliculas',
  standalone: true,
  imports: [ConfirmDialogComponent, PosterComponent, RowActionsMenuComponent, SearchBoxComponent],
  templateUrl: './admin-peliculas.html',
  styleUrls: ['./admin-peliculas.css']
})
export class AdminPeliculasComponent implements OnInit {

  private movieService = inject(MovieService);

  /** True on phones: rows show a single actions menu instead of three buttons. */
  readonly compact = inject(CompactViewport).compact;

  readonly classifications = CLASSIFICATIONS;
  readonly suggestedGenres = SUGGESTED_GENRES;
  readonly maxGenres = MAX_GENRES;
  readonly maxGenreLength = MAX_GENRE_LENGTH;
  readonly genresText = formatGenres;

  private injector = inject(Injector);

  private focusField(id: string) {
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }

  movies = signal<Movie[]>([]);

  /** Text typed in the search box; survives create/edit/delete/poster operations. */
  query = signal('');
  /** Built once per movies list, never per keystroke. */
  private index = computed(() => buildSearchIndex(this.movies(), m => m.title));
  visibleMovies = computed(() => searchIndex(this.index(), this.query()));

  formOpen = signal(false);
  loading = signal(true);
  loadError = signal(false);

  title = signal('');
  genres = signal<string[]>([]);
  genreInput = signal('');
  genreHint = signal('');
  lengthMin = signal<number | null>(null);
  classification = signal('ATP');
  description = signal('');

  /** Id de la película que se está editando; null si el formulario es de alta. */
  editingId = signal<number | null>(null);

  saving = signal(false);
  message = signal<{ type: 'success' | 'error'; text: string } | null>(null);

  /** True while a poster search or the bulk completion is running. */
  posterBusy = signal(false);

  /** Looks up the poster of one movie and updates its row in place. */
  refreshPoster(id: number) {
    if (this.posterBusy()) return;
    this.posterBusy.set(true);
    this.message.set(null);
    this.movieService.refreshPoster(id).subscribe({
      next: (saved) => {
        this.posterBusy.set(false);
        this.movies.update(list => list.map(m => m.id === id ? saved : m));
        this.message.set(saved.posterUrl
          ? { type: 'success', text: `Poster encontrado para «${saved.title}».` }
          : { type: 'error', text: `No encontramos un poster para «${saved.title}». Revisá el título o probá más tarde.` });
      },
      error: (err) => {
        this.posterBusy.set(false);
        this.message.set({ type: 'error', text: extractErrorMessage(err, 'No pudimos buscar el poster. Intentá de nuevo.') });
      }
    });
  }

  /** Items of the per-row actions menu (phones); disabled states mirror the desktop buttons. */
  rowActions(_m: Movie): RowAction[] {
    const busy = this.deletingId() !== null || this.saving();
    return [
      { id: 'buscar-poster', label: 'Buscar poster', disabled: this.posterBusy() },
      { id: 'editar', label: 'Editar', disabled: busy },
      { id: 'eliminar', label: 'Eliminar', tone: 'danger', disabled: busy }
    ];
  }

  onRowAction(m: Movie, id: string) {
    if (id === 'buscar-poster') this.refreshPoster(m.id);
    else if (id === 'editar') this.openEdit(m.id);
    else if (id === 'eliminar') this.askDelete(m.id);
  }

  /** Completes the posters of every movie that lacks one, then refreshes the list. */
  backfillPosters() {
    if (this.posterBusy()) return;
    this.posterBusy.set(true);
    this.message.set(null);
    this.movieService.backfillPosters().subscribe({
      next: (res) => {
        this.posterBusy.set(false);
        if (res.processed === 0 && res.notFound === 0) {
          this.message.set({ type: 'success', text: 'Todas las películas ya tienen poster.' });
        } else {
        this.message.set({ type: 'success', text: `Posters completados: ${res.found} de ${res.processed}. Sin poster: ${res.notFound}.` });
        }
        // Silent reload (no spinner) so the rows show the new posters.
        this.movieService.getMovies().subscribe({ next: (data) => this.movies.set(data), error: () => {} });
      },
      error: (err) => {
        this.posterBusy.set(false);
        this.message.set({ type: 'error', text: extractErrorMessage(err, 'No pudimos completar los posters. Intentá de nuevo.') });
      }
    });
  }

  /** Película pendiente de confirmación de borrado (abre el modal). */
  deleteTarget = signal<Movie | null>(null);
  /** Impacto del borrado (funciones y entradas en cascada); null mientras carga o si falló. */
  deleteImpact = signal<MovieImpact | null>(null);
  impactLoading = signal(false);
  impactFailed = signal(false);
  private impactSub: Subscription | null = null;
  deletingId = signal<number | null>(null);

  valid = computed(() => {
    const t = this.title().trim();
    const len = this.lengthMin();
    return t.length > 0 && t.length <= 100
      && (this.genres().length > 0 || this.genreInput().trim().length > 0)
      && len !== null && Number.isFinite(len) && len >= 10;
  });

  /** Película que se está editando (null en modo alta). */
  private editingMovie = computed(() => {
    const id = this.editingId();
    return id === null ? null : this.movies().find(m => m.id === id) ?? null;
  });

  /** En modo edición, indica si el formulario difiere de la película original. */
  changed = computed(() => {
    const m = this.editingMovie();
    if (!m) return false;
    const g = this.genres();
    return this.title().trim() !== m.title.trim()
      || g.length !== m.genres.length || g.some((x, i) => x !== m.genres[i])
      || this.lengthMin() !== m.lengthMin
      || this.classification() !== m.classification
      || this.description().trim() !== (m.description ?? '').trim();
  });

  hasHorror = computed(() => this.genres().some(g => g.toLowerCase() === 'terror'));
  genresFull = computed(() => this.genres().length >= MAX_GENRES);

  /** Agrega el texto pendiente como género. Devuelve true si no quedó nada pendiente. */
  addGenre(raw: string = this.genreInput()): boolean {
    const g = raw.trim().replace(/\s+/g, ' ');
    this.genreHint.set('');
    if (!g) { this.genreInput.set(''); return true; }
    if (g.length > MAX_GENRE_LENGTH) {
      this.genreHint.set(`Cada género admite hasta ${MAX_GENRE_LENGTH} caracteres.`);
      return false;
    }
    if (this.genres().some(x => x.toLowerCase() === g.toLowerCase())) {
      this.genreHint.set(`«${g}» ya está agregado.`);
      this.genreInput.set('');
      return true;
    }
    if (this.genresFull()) {
      this.genreHint.set(`Máximo ${MAX_GENRES} géneros.`);
      return false;
    }
    this.genres.update(list => [...list, g]);
    this.genreInput.set('');
    return true;
  }

  removeGenre(index: number) {
    this.genreHint.set('');
    this.genres.update(list => list.filter((_, i) => i !== index));
  }

  onGenreInput(value: string) {
    // Una coma escrita o pegada separa géneros.
    if (value.includes(',')) {
      const parts = value.split(',');
      const rest = parts.pop() as string;
      for (const p of parts) this.addGenre(p);
      this.genreInput.set(rest);
      return;
    }
    this.genreInput.set(value);
  }

  onGenreKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.addGenre();
    } else if (event.key === 'Backspace' && this.genreInput() === '' && this.genres().length > 0) {
      this.removeGenre(this.genres().length - 1);
    }
  }

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.loadError.set(false);
    this.movieService.getMovies().subscribe({
      next: (data) => {
        this.movies.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        console.error('Error trayendo películas:', err);
        this.loadError.set(true);
        this.loading.set(false);
      }
    });
  }

  openForm() {
    this.resetForm();
    this.formOpen.set(true);
    this.focusField('movie-title');
  }

  cancelForm() {
    if (this.saving()) return;
    this.resetForm();
    this.formOpen.set(false);
  }

  openEdit(id: number) {
    if (this.saving() || this.deletingId() !== null) return;
    const m = this.movies().find(x => x.id === id);
    if (!m) return;
    this.resetForm();
    this.editingId.set(id);
    this.title.set(m.title);
    this.genres.set([...m.genres]);
    this.lengthMin.set(m.lengthMin);
    this.classification.set(m.classification);
    this.description.set(m.description ?? '');
    this.message.set(null);
    this.formOpen.set(true);
    this.focusField('movie-title');
  }

  submit() {
    if (this.editingId() !== null) this.update();
    else this.create();
  }

  update() {
    const id = this.editingId();
    if (id === null || this.saving()) return;
    if (this.genreInput().trim() && !this.addGenre()) return;
    if (!this.valid() || !this.changed()) return;
    const desc = this.description().trim();
    this.saving.set(true);
    this.message.set(null);
    this.movieService.updateMovie(id, {
      title: this.title().trim(),
      genres: [...this.genres()],
      lengthMin: this.lengthMin() as number,
      classification: this.classification(),
      ...(desc ? { description: desc } : {})
    }).subscribe({
      next: (saved) => {
        this.movies.update(list => list.map(m => m.id === id ? saved : m));
        this.resetForm();
        this.formOpen.set(false);
        this.saving.set(false);
        this.message.set({ type: 'success', text: `Película «${saved.title}» actualizada.` });
      },
      error: (err) => {
        this.saving.set(false);
        if (err?.status === 404) {
          this.movies.update(list => list.filter(m => m.id !== id));
          this.resetForm();
          this.formOpen.set(false);
          this.message.set({ type: 'error', text: 'La película ya no existe.' });
        } else {
          this.message.set({ type: 'error', text: extractErrorMessage(err, 'No pudimos guardar los cambios. Intentá de nuevo.') });
        }
      }
    });
  }

  /** Cierra el formulario si estaba editando la película indicada (ya no existe). */
  private closeFormIfEditing(id: number) {
    if (this.editingId() !== id) return;
    this.resetForm();
    this.formOpen.set(false);
  }

  private resetForm() {
    this.editingId.set(null);
    this.title.set('');
    this.genres.set([]);
    this.genreInput.set('');
    this.genreHint.set('');
    this.lengthMin.set(null);
    this.classification.set('ATP');
    this.description.set('');
  }

  onLengthInput(value: string) {
    this.lengthMin.set(value === '' ? null : Number(value));
  }

  create() {
    if (this.saving()) return;
    if (this.genreInput().trim() && !this.addGenre()) return;
    if (!this.valid()) return;
    const desc = this.description().trim();
    this.saving.set(true);
    this.message.set(null);
    this.movieService.createMovie({
      title: this.title().trim(),
      genres: [...this.genres()],
      lengthMin: this.lengthMin() as number,
      classification: this.classification(),
      ...(desc ? { description: desc } : {})
    }).subscribe({
      next: (saved) => {
        this.movies.update(list => [...list, saved]);
        this.resetForm();
        this.formOpen.set(false);
        this.saving.set(false);
        this.message.set({ type: 'success', text: `Película «${saved.title}» creada.` });
      },
      error: (err) => {
        this.saving.set(false);
        this.message.set({ type: 'error', text: extractErrorMessage(err, 'No pudimos crear la película. Intentá de nuevo.') });
      }
    });
  }

  askDelete(id: number) {
    const target = this.movies().find(m => m.id === id) ?? null;
    this.impactSub?.unsubscribe();
    this.impactSub = null;
    this.deleteImpact.set(null);
    this.impactFailed.set(false);
    this.deleteTarget.set(target);
    if (!target) return;
    this.impactLoading.set(true);
    this.impactSub = this.movieService.getImpact(id).subscribe({
      next: (impact) => {
        this.deleteImpact.set(impact);
        this.impactLoading.set(false);
      },
      error: (err) => {
        this.impactLoading.set(false);
        if (err?.status === 404) {
          this.deleteTarget.set(null);
          this.movies.update(list => list.filter(m => m.id !== id));
          this.closeFormIfEditing(id);
          this.message.set({ type: 'error', text: 'La película ya no existe.' });
        } else {
          this.impactFailed.set(true);
        }
      }
    });
  }

  cancelDelete() {
    if (this.deletingId() !== null) return;
    this.impactSub?.unsubscribe();
    this.impactSub = null;
    this.impactLoading.set(false);
    this.deleteTarget.set(null);
  }

  confirmDelete(id: number) {
    if (this.deletingId() !== null) return;
    if (this.impactLoading()) return;
    const impact = this.deleteImpact();
    this.deletingId.set(id);
    this.message.set(null);
    this.movieService.deleteMovie(id).subscribe({
      next: () => {
        this.movies.update(list => list.filter(m => m.id !== id));
        this.closeFormIfEditing(id);
        this.deletingId.set(null);
        this.deleteTarget.set(null);
        const parts: string[] = [];
        if (impact && impact.functions > 0) parts.push(`${impact.functions} ${impact.functions === 1 ? 'función' : 'funciones'}`);
        if (impact && impact.ticketsSold > 0) parts.push(`${impact.ticketsSold} ${impact.ticketsSold === 1 ? 'entrada vendida' : 'entradas vendidas'}`);
        const text = parts.length ? `Película eliminada junto con ${parts.join(' y ')}.` : 'Película eliminada.';
        this.message.set({ type: 'success', text });
      },
      error: (err) => {
        this.deletingId.set(null);
        this.deleteTarget.set(null);
        const text = err?.status === 404
          ? 'La película ya no existe.'
          : extractErrorMessage(err, 'No pudimos eliminar la película. Intentá de nuevo.');
        this.message.set({ type: 'error', text });
        if (err?.status === 404) {
          this.movies.update(list => list.filter(m => m.id !== id));
          this.closeFormIfEditing(id);
        }
      }
    });
  }
}
