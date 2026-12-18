import { Component, Injector, OnInit, afterNextRender, computed, inject, signal } from '@angular/core';

import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog';
import { MovieService } from '../../services/movie.service';
import { CLASSIFICATIONS, Movie } from '../../models/movie.model';
import { extractErrorMessage } from '../../models/api-error.model';

@Component({
  selector: 'app-admin-peliculas',
  standalone: true,
  imports: [ConfirmDialogComponent],
  templateUrl: './admin-peliculas.html',
  styleUrls: ['./admin-peliculas.css']
})
export class AdminPeliculasComponent implements OnInit {

  private movieService = inject(MovieService);

  readonly classifications = CLASSIFICATIONS;
  readonly genres = ['Acción', 'Aventura', 'Animación', 'Comedia', 'Drama', 'Ciencia ficción', 'Terror', 'Suspenso', 'Romance', 'Documental'];

  private injector = inject(Injector);

  private focusField(id: string) {
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }

  movies = signal<Movie[]>([]);
  formOpen = signal(false);
  loading = signal(true);
  loadError = signal(false);

  title = signal('');
  genre = signal('');
  lengthMin = signal<number | null>(null);
  classification = signal('ATP');
  description = signal('');

  saving = signal(false);
  message = signal<{ type: 'success' | 'error'; text: string } | null>(null);

  /** Película pendiente de confirmación de borrado (abre el modal). */
  deleteTarget = signal<Movie | null>(null);
  /** Líneas de advertencia extra para el modal de borrado. */
  deleteWarnings = computed<string[]>(() => []);
  deletingId = signal<number | null>(null);

  valid = computed(() => {
    const t = this.title().trim();
    const len = this.lengthMin();
    return t.length > 0 && t.length <= 100
      && this.genre().trim().length > 0
      && len !== null && Number.isFinite(len) && len >= 10;
  });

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
    this.formOpen.set(true);
    this.focusField('movie-title');
  }

  cancelForm() {
    if (this.saving()) return;
    this.resetForm();
    this.formOpen.set(false);
  }

  private resetForm() {
    this.title.set('');
    this.genre.set('');
    this.lengthMin.set(null);
    this.classification.set('ATP');
    this.description.set('');
  }

  onLengthInput(value: string) {
    this.lengthMin.set(value === '' ? null : Number(value));
  }

  create() {
    if (!this.valid() || this.saving()) return;
    const desc = this.description().trim();
    this.saving.set(true);
    this.message.set(null);
    this.movieService.createMovie({
      title: this.title().trim(),
      genre: this.genre().trim(),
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
    this.deleteTarget.set(this.movies().find(m => m.id === id) ?? null);
  }

  cancelDelete() {
    if (this.deletingId() !== null) return;
    this.deleteTarget.set(null);
  }

  confirmDelete(id: number) {
    if (this.deletingId() !== null) return;
    this.deletingId.set(id);
    this.message.set(null);
    this.movieService.deleteMovie(id).subscribe({
      next: () => {
        this.movies.update(list => list.filter(m => m.id !== id));
        this.deletingId.set(null);
        this.deleteTarget.set(null);
        this.message.set({ type: 'success', text: 'Película eliminada.' });
      },
      error: (err) => {
        this.deletingId.set(null);
        this.deleteTarget.set(null);
        const text = err?.status === 404
          ? 'La película ya no existe.'
          : extractErrorMessage(err, 'No pudimos eliminar la película. Intentá de nuevo.');
        this.message.set({ type: 'error', text });
        if (err?.status === 404) this.movies.update(list => list.filter(m => m.id !== id));
      }
    });
  }
}
