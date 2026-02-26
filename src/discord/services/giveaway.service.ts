import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, ChatInputCommandInteraction, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ButtonInteraction, PermissionFlagsBits } from 'discord.js';
import { PrismaService } from '../../prisma.service';

@Injectable()
export class GiveawayService {
  private readonly logger = new Logger(GiveawayService.name);
  private giveawayTimers: Map<number, NodeJS.Timeout> = new Map();

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {}

  setup(client: Client) {
    client.on('interactionCreate', async (interaction) => {
      if (interaction.isChatInputCommand() && interaction.commandName === 'giveaway') {
        await this.handleGiveawayCommand(interaction);
      }

      if (interaction.isButton() && interaction.customId.startsWith('giveaway_')) {
        await this.handleGiveawayButton(interaction);
      }
    });

    this.restoreActiveGiveaways(client);
    this.logger.log('🎁 Giveaway system initialized');
  }

  private async restoreActiveGiveaways(client: Client) {
    try {
      const activeGiveaways = await this.prisma.giveaways.findMany({
        where: { ended: false },
      });

      for (const giveaway of activeGiveaways) {
        const timeUntilEnd = new Date(giveaway.endsat).getTime() - Date.now();

        if (timeUntilEnd > 0) {
          this.scheduleGiveawayEnd(client, giveaway.id, timeUntilEnd);
        } else {
          await this.endGiveaway(client, giveaway.id);
        }
      }
    } catch (error) {
      this.logger.error(`Error restoring giveaways: ${error.message}`);
    }
  }

  private async handleGiveawayCommand(interaction: ChatInputCommandInteraction) {
    try {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        await interaction.reply({
          content: '❌ Solo los administradores pueden crear sorteos.',
          ephemeral: true,
        });
        return;
      }

      await interaction.deferReply({ ephemeral: true });

      const duration = interaction.options.getString('duracion', true);
      const winners = interaction.options.getInteger('ganadores') || 1;
      const prize = interaction.options.getString('premio', true);

      const durationMs = this.parseDuration(duration);
      if (!durationMs) {
        await interaction.editReply('❌ Duración inválida. Usa: 30s, 5m, 1h, 2d');
        return;
      }

      // Sin límite mínimo - cualquier duración es válida

      const endsAt = new Date(Date.now() + durationMs);
      const endsAtTimestamp = Math.floor(endsAt.getTime() / 1000);

      const embed = new EmbedBuilder()
        .setColor('#FF1493')
        .setTitle('🎉 ¡SORTEO EN CURSO! 🎉')
        .setDescription(
          `**Premio:** ${prize}\n\n` +
          `**Ganadores:** ${winners}\n` +
          `**Termina:** <t:${endsAtTimestamp}:R>\n\n` +
          `**Participantes:** 0\n\n` +
          `🎫 **¡Haz clic en el botón de abajo para participar!**\n\n` +
          `━━━━━━━━━━━━━━━━━━━`
        )
        .setFooter({ text: `Creado por ${interaction.user.username}` })
        .setTimestamp();

      const button = new ButtonBuilder()
        .setCustomId('giveaway_participate')
        .setLabel('🎫 Participar')
        .setStyle(ButtonStyle.Success);

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(button);

      // Get designated giveaway channel
      const giveawayChannelId = this.configService.get<string>('GIVEAWAY_CHANNEL_ID');
      if (!giveawayChannelId) {
        await interaction.editReply('❌ El canal de sorteos no está configurado.');
        return;
      }

      const giveawayChannel = await interaction.guild?.channels.fetch(giveawayChannelId);
      if (!giveawayChannel || !giveawayChannel.isTextBased()) {
        await interaction.editReply('❌ No se puede acceder al canal de sorteos.');
        return;
      }

      const message = await giveawayChannel.send({
        embeds: [embed],
        components: [row],
      });

      const giveaway = await this.prisma.giveaways.create({
        data: {
          messageid: message.id,
          channelid: message.channelId,
          prize: prize,
          winners: winners,
          endsat: endsAt,
        },
      });

      this.scheduleGiveawayEnd(interaction.client, giveaway.id, durationMs);

      await interaction.editReply(
        `✅ ¡Sorteo creado exitosamente!\n\n` +
        `**Premio:** ${prize}\n` +
        `**Ganadores:** ${winners}\n` +
        `**Termina:** <t:${endsAtTimestamp}:R>\n\n` +
        `📍 **Ver sorteo:** <#${giveawayChannelId}>\n` +
        `🔗 [Ir al sorteo](https://discord.com/channels/${interaction.guildId}/${giveawayChannelId}/${message.id})`
      );
    } catch (error) {
      this.logger.error(`Error creating giveaway: ${error.message}`);
      try {
        await interaction.editReply('❌ Error al crear el sorteo.');
      } catch {}
    }
  }

  private async handleGiveawayButton(interaction: ButtonInteraction) {
    try {
      await interaction.deferReply({ ephemeral: true });

      const giveaway = await this.prisma.giveaways.findUnique({
        where: { messageid: interaction.message.id },
        include: { participants: true },
      });

      if (!giveaway) {
        await interaction.editReply('❌ Este sorteo ya no existe.');
        return;
      }

      if (giveaway.ended) {
        await interaction.editReply('❌ Este sorteo ya terminó.');
        return;
      }

      const alreadyParticipating = giveaway.participants.some(
        (p) => p.userid === interaction.user.id
      );

      if (alreadyParticipating) {
        await interaction.editReply('ℹ️ Ya estás participando en este sorteo.');
        return;
      }

      await this.prisma.giveaway_participants.create({
        data: {
          giveawayid: giveaway.id,
          userid: interaction.user.id,
          username: interaction.user.username,
        },
      });

      const newParticipantCount = giveaway.participants.length + 1;
      await this.updateGiveawayMessage(interaction.client, giveaway.id, newParticipantCount);

      await interaction.editReply('✅ ¡Te has unido al sorteo! 🎉 ¡Buena suerte!');
    } catch (error) {
      this.logger.error(`Error in giveaway button: ${error.message}`);
      try {
        await interaction.editReply('❌ Error al unirte al sorteo.');
      } catch {}
    }
  }

  private async updateGiveawayMessage(client: Client, giveawayId: number, participantCount: number) {
    try {
      const giveaway = await this.prisma.giveaways.findUnique({
        where: { id: giveawayId },
      });

      if (!giveaway) return;

      const channel = await client.channels.fetch(giveaway.channelid);
      if (!channel || !channel.isTextBased()) return;

      const message = await channel.messages.fetch(giveaway.messageid);
      if (!message) return;

      const endsAtTimestamp = Math.floor(new Date(giveaway.endsat).getTime() / 1000);

      const embed = new EmbedBuilder()
        .setColor('#FF1493')
        .setTitle('🎉 ¡SORTEO EN CURSO! 🎉')
        .setDescription(
          `**Premio:** ${giveaway.prize}\n\n` +
          `**Ganadores:** ${giveaway.winners}\n` +
          `**Termina:** <t:${endsAtTimestamp}:R>\n\n` +
          `**Participantes:** ${participantCount}\n\n` +
          `🎫 **¡Haz clic en el botón de abajo para participar!**\n\n` +
          `━━━━━━━━━━━━━━━━━━━`
        )
        .setFooter({ text: message.embeds[0].footer?.text || '' })
        .setTimestamp();

      await message.edit({ embeds: [embed] });
    } catch (error) {
      this.logger.error(`Error updating giveaway message: ${error.message}`);
    }
  }

  private scheduleGiveawayEnd(client: Client, giveawayId: number, durationMs: number) {
    const timer = setTimeout(async () => {
      await this.endGiveaway(client, giveawayId);
      this.giveawayTimers.delete(giveawayId);
    }, durationMs);

    this.giveawayTimers.set(giveawayId, timer);
  }

  private async endGiveaway(client: Client, giveawayId: number) {
    try {
      const giveaway = await this.prisma.giveaways.findUnique({
        where: { id: giveawayId },
        include: { participants: true },
      });

      if (!giveaway || giveaway.ended) return;

      await this.prisma.giveaways.update({
        where: { id: giveawayId },
        data: { ended: true },
      });

      const channel = await client.channels.fetch(giveaway.channelid);
      if (!channel || !channel.isTextBased()) return;

      const message = await channel.messages.fetch(giveaway.messageid);

      if (giveaway.participants.length === 0) {
        const embed = new EmbedBuilder()
          .setColor('#FF0000')
          .setTitle('😞 Sorteo Finalizado')
          .setDescription(
            `**Premio:** ${giveaway.prize}\n\n` +
            `❌ **No hubo participantes**\n\n` +
            `━━━━━━━━━━━━━━━━━━━`
          )
          .setTimestamp();

        await message.edit({ embeds: [embed], components: [] });
        return;
      }

      const winners = this.selectRandomWinners(giveaway.participants, giveaway.winners);
      const winnerMentions = winners.map((w) => `<@${w.userid}>`).join(', ');

      const embed = new EmbedBuilder()
        .setColor('#00FF00')
        .setTitle('🎉 ¡SORTEO FINALIZADO! 🎉')
        .setDescription(
          `**Premio:** ${giveaway.prize}\n\n` +
          `🏆 **Ganador(es):** ${winnerMentions}\n\n` +
          `**Participantes:** ${giveaway.participants.length}\n\n` +
          `━━━━━━━━━━━━━━━━━━━`
        )
        .setTimestamp();

      await message.edit({ embeds: [embed], components: [] });

      if ('send' in channel) {
        await channel.send({
          content: `🎊 ¡Felicidades ${winnerMentions}! ¡Ganaste **${giveaway.prize}**! 🎊`,
        });
      }
    } catch (error) {
      this.logger.error(`Error ending giveaway: ${error.message}`);
    }
  }

  private selectRandomWinners(participants: any[], count: number): any[] {
    const shuffled = [...participants].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, shuffled.length));
  }

  private parseDuration(duration: string): number | null {
    const match = duration.match(/^(\d+)([smhd])$/);
    if (!match) return null;

    const value = parseInt(match[1]);
    const unit = match[2];

    switch (unit) {
      case 's': return value * 1000; // segundos
      case 'm': return value * 60 * 1000; // minutos
      case 'h': return value * 60 * 60 * 1000; // horas
      case 'd': return value * 24 * 60 * 60 * 1000; // días
      default: return null;
    }
  }
}
