import { Injectable, Logger } from '@nestjs/common';
import {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  VoiceConnection,
  AudioPlayer,
  entersState,
  VoiceConnectionStatus,
  StreamType,
} from '@discordjs/voice';
import { VoiceBasedChannel } from 'discord.js';
import ytdl from 'discord-ytdl-core';
import ytsr from 'ytsr';

interface Song {
  title: string;
  url: string;
  duration: string;
  thumbnail: string;
  requestedBy: string;
}

interface GuildQueue {
  connection: VoiceConnection;
  player: AudioPlayer;
  songs: Song[];
  isPlaying: boolean;
  volume: number;
}

@Injectable()
export class MusicService {
  private readonly logger = new Logger(MusicService.name);
  private queues: Map<string, GuildQueue> = new Map();

  constructor() {
    this.logger.log('✅ YouTube service initialized with discord-ytdl-core');
  }

  /**
   * Reproduce una canción desde YouTube o Spotify
   */
  async play(
    voiceChannel: VoiceBasedChannel,
    query: string,
    requestedBy: string,
  ): Promise<{ success: boolean; message: string; song?: Song }> {
    try {
      const guildId = voiceChannel.guild.id;
      this.logger.log(`🎵 Play request: "${query}" by ${requestedBy}`);

      // Validar el query (URL o búsqueda)
      const songInfo = await this.getSongInfo(query);
      if (!songInfo) {
        return {
          success: false,
          message: '❌ No se pudo encontrar la canción. Intenta con otro link o búsqueda.',
        };
      }

      const song: Song = {
        title: songInfo.title,
        url: songInfo.url,
        duration: this.formatDuration(songInfo.durationInSec),
        thumbnail: songInfo.thumbnails[0]?.url || '',
        requestedBy,
      };

      // Obtener o crear la cola del servidor
      let queue = this.queues.get(guildId);

      if (!queue) {
        // Crear nueva conexión y cola
        const connection = joinVoiceChannel({
          channelId: voiceChannel.id,
          guildId: voiceChannel.guild.id,
          adapterCreator: voiceChannel.guild.voiceAdapterCreator,
        });

        const player = createAudioPlayer();
        connection.subscribe(player);

        queue = {
          connection,
          player,
          songs: [],
          isPlaying: false,
          volume: 0.5,
        };

        this.queues.set(guildId, queue);

        // Event: Canción terminó
        player.on(AudioPlayerStatus.Idle, () => {
          this.playNext(guildId);
        });

        // Event: Error
        player.on('error', (error) => {
          this.logger.error(`Player error: ${error.message}`);
          this.playNext(guildId);
        });

        // Asegurar que la conexión esté lista
        try {
          await entersState(connection, VoiceConnectionStatus.Ready, 30_000);
        } catch (error) {
          this.logger.error('Failed to connect to voice channel');
          connection.destroy();
          this.queues.delete(guildId);
          return {
            success: false,
            message: '❌ No se pudo conectar al canal de voz.',
          };
        }
      }

      // Agregar canción a la cola
      queue.songs.push(song);

      if (!queue.isPlaying) {
        this.playSong(guildId);
        return {
          success: true,
          message: `🎵 **Reproduciendo ahora:** ${song.title}`,
          song,
        };
      } else {
        return {
          success: true,
          message: `✅ **Agregado a la cola:** ${song.title}\n📍 Posición: ${queue.songs.length}`,
          song,
        };
      }
    } catch (error) {
      this.logger.error('Error playing song:', error);
      
      // Provide specific error messages
      let errorMessage = '❌ Error al reproducir la canción.';
      
      if (error.message && error.message.includes('429')) {
        errorMessage = '❌ **YouTube está bloqueando las peticiones por exceso de uso.**\n\n' +
                       '💡 **Soluciones:**\n' +
                       '• Espera 5-10 minutos e intenta de nuevo\n' +
                       '• Usa URLs directas de YouTube en lugar de buscar por nombre\n' +
                       '• Considera usar videos menos populares';
      } else if (error.message && error.message.includes('410')) {
        errorMessage = '❌ **Este video ya no está disponible.**\n\n' +
                       '💡 **Posibles causas:**\n' +
                       '• El video fue eliminado por el autor\n' +
                       '• El video fue bloqueado por derechos de autor\n' +
                       '• El video fue marcado como privado\n\n' +
                       '🔍 **Solución:** Intenta buscar otra versión de la canción';
      } else if (error.message && error.message.includes('403')) {
        errorMessage = '❌ YouTube bloqueó la petición. Intenta con otra canción o URL.';
      } else if (error.message) {
        errorMessage = `❌ Error: ${error.message}`;
      }
      
      return {
        success: false,
        message: errorMessage,
      };
    }
  }

  /**
   * Reproduce la siguiente canción de la cola
   */
  private async playSong(guildId: string) {
    const queue = this.queues.get(guildId);
    if (!queue || queue.songs.length === 0) {
      if (queue) {
        queue.isPlaying = false;
      }
      return;
    }

    const song = queue.songs[0];
    queue.isPlaying = true;

    try {
      // Obtener stream de audio con discord-ytdl-core
      this.logger.log(`🎵 Creating audio stream for: ${song.title}`);
      
      const stream = ytdl(song.url, {
        filter: 'audioonly',
        quality: 'highestaudio',
        highWaterMark: 1 << 25, // 32MB buffer
        opusEncoded: true, // Get Opus encoded audio for better performance
      });

      const resource = createAudioResource(stream, {
        inputType: StreamType.Opus,
      });

      queue.player.play(resource);
      this.logger.log(`🎵 Playing: ${song.title}`);
    } catch (error) {
      this.logger.error('Error creating audio stream:', error);
      queue.songs.shift(); // Remover canción problemática
      this.playNext(guildId);
    }
  }

  /**
   * Salta a la siguiente canción
   */
  private playNext(guildId: string) {
    const queue = this.queues.get(guildId);
    if (!queue) return;

    queue.songs.shift(); // Remover canción actual

    if (queue.songs.length > 0) {
      this.playSong(guildId);
    } else {
      queue.isPlaying = false;
      this.logger.log('Queue finished, staying connected');
    }
  }

  /**
   * Salta la canción actual
   */
  skip(guildId: string): { success: boolean; message: string } {
    const queue = this.queues.get(guildId);
    if (!queue || !queue.isPlaying) {
      return { success: false, message: '❌ No hay música reproduciéndose.' };
    }

    queue.player.stop();
    return { success: true, message: '⏭️ Canción saltada.' };
  }

  /**
   * Detiene la música y limpia la cola
   */
  stop(guildId: string): { success: boolean; message: string } {
    const queue = this.queues.get(guildId);
    if (!queue) {
      return { success: false, message: '❌ No hay música reproduciéndose.' };
    }

    queue.songs = [];
    queue.player.stop();
    queue.connection.destroy();
    this.queues.delete(guildId);

    return { success: true, message: '⏹️ Música detenida y cola limpiada.' };
  }

  /**
   * Pausa la reproducción
   */
  pause(guildId: string): { success: boolean; message: string } {
    const queue = this.queues.get(guildId);
    if (!queue || !queue.isPlaying) {
      return { success: false, message: '❌ No hay música reproduciéndose.' };
    }

    if (queue.player.pause()) {
      return { success: true, message: '⏸️ Música pausada.' };
    }

    return { success: false, message: '❌ No se pudo pausar la música.' };
  }

  /**
   * Reanuda la reproducción
   */
  resume(guildId: string): { success: boolean; message: string } {
    const queue = this.queues.get(guildId);
    if (!queue) {
      return { success: false, message: '❌ No hay música en cola.' };
    }

    if (queue.player.unpause()) {
      return { success: true, message: '▶️ Música reanudada.' };
    }

    return { success: false, message: '❌ La música no está pausada.' };
  }

  /**
   * Obtiene la cola actual
   */
  getQueue(guildId: string): Song[] | null {
    const queue = this.queues.get(guildId);
    return queue ? queue.songs : null;
  }

  /**
   * Obtiene información de una canción desde YouTube
   */
  private async getSongInfo(query: string): Promise<any | null> {
    try {
      let videoUrl = query;

      // Si no es una URL, buscar en YouTube
      if (!query.includes('youtube.com') && !query.includes('youtu.be')) {
        this.logger.log(`🔍 Searching YouTube for: ${query}`);
        
        try {
          const searchResults = await ytsr(query, { limit: 1 });
          const videos = searchResults.items.filter((item: any) => item.type === 'video') as any[];
          
          if (videos && videos.length > 0) {
            videoUrl = (videos[0] as any).url;
            this.logger.log(`✅ Found: ${(videos[0] as any).title}`);
          } else {
            this.logger.warn('No videos found for query');
            return null;
          }
        } catch (searchError: any) {
          this.logger.error(`Search failed: ${searchError.message}`);
          return null;
        }
      }

      // Validar y obtener información del video
      this.logger.log(`🔍 Fetching video info from URL: ${videoUrl}`);
      if (!ytdl.validateURL(videoUrl)) {
        this.logger.error(`❌ Invalid YouTube URL: ${videoUrl}`);
        return null;
      }

      const info = await ytdl.getInfo(videoUrl);
      
      return {
        title: info.videoDetails.title,
        url: info.videoDetails.video_url,
        durationInSec: parseInt(info.videoDetails.lengthSeconds),
        thumbnails: info.videoDetails.thumbnails || [{ url: '' }],
      };
    } catch (error) {
      // Check for specific errors
      if (error.message && error.message.includes('429')) {
        this.logger.error('❌ YouTube rate limit reached (429). Try again in a few minutes.');
      } else if (error.message && error.message.includes('410')) {
        this.logger.error('❌ Video no longer available (410 Gone). Video may have been deleted.');
      } else if (error.message && error.message.includes('403')) {
        this.logger.error('❌ YouTube blocked the request (403).');
      } else {
        this.logger.error(`❌ Error getting song info: ${error.message || error}`);
      }
      
      // Re-throw the error so the caller can handle it
      throw error;
    }
  }

  /**
   * Formatea la duración en segundos a MM:SS
   */
  private formatDuration(seconds: number): string {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }

  /**
   * Obtiene la canción que se está reproduciendo actualmente
   */
  getNowPlaying(guildId: string): Song | null {
    const queue = this.queues.get(guildId);
    if (queue && queue.songs.length > 0) {
      return queue.songs[0];
    }
    return null;
  }
}
