import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder,
  GuildMember,
} from 'discord.js';
import { MusicService } from '../services/music.service';

export const musicCommands = [
  // Comando /play
  {
    data: new SlashCommandBuilder()
      .setName('play')
      .setDescription('Reproduce música desde YouTube o Spotify')
      .addStringOption((option) =>
        option
          .setName('cancion')
          .setDescription('URL de YouTube/Spotify o nombre de la canción')
          .setRequired(true),
      ),
    async execute(
      interaction: ChatInputCommandInteraction,
      musicService: MusicService,
    ) {
      const member = interaction.member as GuildMember;
      const voiceChannel = member.voice.channel;

      if (!voiceChannel) {
        return interaction.reply({
          content: '❌ Debes estar en un canal de voz para usar este comando.',
          ephemeral: true,
        });
      }

      const query = interaction.options.getString('cancion', true);

      await interaction.deferReply();

      const result = await musicService.play(
        voiceChannel,
        query,
        interaction.user.username,
      );

      if (result.success && result.song) {
        const embed = new EmbedBuilder()
          .setColor('#00FF00')
          .setTitle('🎵 Música')
          .setDescription(result.message)
          .setThumbnail(result.song.thumbnail)
          .addFields(
            { name: '⏱️ Duración', value: result.song.duration, inline: true },
            {
              name: '👤 Solicitado por',
              value: result.song.requestedBy,
              inline: true,
            },
          )
          .setTimestamp();

        return interaction.editReply({ embeds: [embed] });
      } else {
        return interaction.editReply({ content: result.message });
      }
    },
  },

  // Comando /skip
  {
    data: new SlashCommandBuilder()
      .setName('skip')
      .setDescription('Salta la canción actual'),
    async execute(
      interaction: ChatInputCommandInteraction,
      musicService: MusicService,
    ) {
      const member = interaction.member as GuildMember;
      const voiceChannel = member.voice.channel;

      if (!voiceChannel) {
        return interaction.reply({
          content: '❌ Debes estar en un canal de voz para usar este comando.',
          ephemeral: true,
        });
      }

      const result = musicService.skip(interaction.guildId!);
      return interaction.reply({ content: result.message, ephemeral: true });
    },
  },

  // Comando /stop
  {
    data: new SlashCommandBuilder()
      .setName('stop')
      .setDescription('Detiene la música y limpia la cola'),
    async execute(
      interaction: ChatInputCommandInteraction,
      musicService: MusicService,
    ) {
      const member = interaction.member as GuildMember;
      const voiceChannel = member.voice.channel;

      if (!voiceChannel) {
        return interaction.reply({
          content: '❌ Debes estar en un canal de voz para usar este comando.',
          ephemeral: true,
        });
      }

      const result = musicService.stop(interaction.guildId!);
      return interaction.reply({ content: result.message, ephemeral: true });
    },
  },

  // Comando /pause
  {
    data: new SlashCommandBuilder()
      .setName('pause')
      .setDescription('Pausa la música actual'),
    async execute(
      interaction: ChatInputCommandInteraction,
      musicService: MusicService,
    ) {
      const member = interaction.member as GuildMember;
      const voiceChannel = member.voice.channel;

      if (!voiceChannel) {
        return interaction.reply({
          content: '❌ Debes estar en un canal de voz para usar este comando.',
          ephemeral: true,
        });
      }

      const result = musicService.pause(interaction.guildId!);
      return interaction.reply({ content: result.message, ephemeral: true });
    },
  },

  // Comando /resume
  {
    data: new SlashCommandBuilder()
      .setName('resume')
      .setDescription('Reanuda la música pausada'),
    async execute(
      interaction: ChatInputCommandInteraction,
      musicService: MusicService,
    ) {
      const member = interaction.member as GuildMember;
      const voiceChannel = member.voice.channel;

      if (!voiceChannel) {
        return interaction.reply({
          content: '❌ Debes estar en un canal de voz para usar este comando.',
          ephemeral: true,
        });
      }

      const result = musicService.resume(interaction.guildId!);
      return interaction.reply({ content: result.message, ephemeral: true });
    },
  },

  // Comando /queue
  {
    data: new SlashCommandBuilder()
      .setName('queue')
      .setDescription('Muestra la cola de reproducción actual'),
    async execute(
      interaction: ChatInputCommandInteraction,
      musicService: MusicService,
    ) {
      const queue = musicService.getQueue(interaction.guildId!);

      if (!queue || queue.length === 0) {
        return interaction.reply({
          content: '❌ No hay canciones en la cola.',
          ephemeral: true,
        });
      }

      const nowPlaying = queue[0];
      const upcoming = queue.slice(1, 11); // Máximo 10 canciones siguientes

      const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle('🎵 Cola de Reproducción')
        .setThumbnail(nowPlaying.thumbnail)
        .addFields({
          name: '🎵 Reproduciendo ahora',
          value: `**${nowPlaying.title}**\n⏱️ ${nowPlaying.duration} | 👤 ${nowPlaying.requestedBy}`,
        });

      if (upcoming.length > 0) {
        const upcomingList = upcoming
          .map(
            (song, index) =>
              `**${index + 1}.** ${song.title}\n⏱️ ${song.duration} | 👤 ${song.requestedBy}`,
          )
          .join('\n\n');

        embed.addFields({
          name: `📋 Próximas (${queue.length - 1} en total)`,
          value: upcomingList,
        });
      }

      if (queue.length > 11) {
        embed.setFooter({ text: `Y ${queue.length - 11} canciones más...` });
      }

      return interaction.reply({ embeds: [embed] });
    },
  },

  // Comando /nowplaying
  {
    data: new SlashCommandBuilder()
      .setName('nowplaying')
      .setDescription('Muestra la canción que se está reproduciendo'),
    async execute(
      interaction: ChatInputCommandInteraction,
      musicService: MusicService,
    ) {
      const nowPlaying = musicService.getNowPlaying(interaction.guildId!);

      if (!nowPlaying) {
        return interaction.reply({
          content: '❌ No hay música reproduciéndose actualmente.',
          ephemeral: true,
        });
      }

      const embed = new EmbedBuilder()
        .setColor('#00FF00')
        .setTitle('🎵 Reproduciendo Ahora')
        .setDescription(`**${nowPlaying.title}**`)
        .setThumbnail(nowPlaying.thumbnail)
        .addFields(
          { name: '⏱️ Duración', value: nowPlaying.duration, inline: true },
          {
            name: '👤 Solicitado por',
            value: nowPlaying.requestedBy,
            inline: true,
          },
        )
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    },
  },
];
