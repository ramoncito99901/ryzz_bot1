import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, ChatInputCommandInteraction, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ButtonInteraction, PermissionFlagsBits } from 'discord.js';
import { PrismaService } from '../../prisma.service';

@Injectable()
export class SuggestionService {
  private readonly logger = new Logger(SuggestionService.name);

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {}

  setup(client: Client) {
    client.on('interactionCreate', async (interaction) => {
      if (interaction.isChatInputCommand() && interaction.commandName === 'sugerencia') {
        await this.handleSuggestionCommand(interaction);
      }

      if (interaction.isButton() && interaction.customId.startsWith('suggestion_')) {
        await this.handleSuggestionButton(interaction);
      }
    });

    this.logger.log('💡 Suggestion system initialized');
  }

  private async handleSuggestionCommand(interaction: ChatInputCommandInteraction) {
    try {
      const suggestionChannelId = this.configService.get<string>('SUGGESTION_CHANNEL_ID');

      if (interaction.channelId !== suggestionChannelId) {
        await interaction.reply({
          content: `❌ Este comando solo se puede usar en <#${suggestionChannelId}>`,
          ephemeral: true,
        });
        return;
      }

      await interaction.deferReply({ ephemeral: true });

      const suggestionText = interaction.options.getString('texto', true);

      const embed = new EmbedBuilder()
        .setColor('#3498DB')
        .setTitle('💡 Nueva Sugerencia')
        .setDescription(suggestionText)
        .addFields(
          { name: '👤 Autor', value: `${interaction.user.username}`, inline: true },
          { name: '📊 Estado', value: '⏳ Pendiente', inline: true },
          { name: '👍 Votos', value: '0', inline: true }
        )
        .setFooter({ text: `ID: ${interaction.user.id}` })
        .setTimestamp();

      const approveButton = new ButtonBuilder()
        .setCustomId('suggestion_approve')
        .setLabel('✅ Aprobar')
        .setStyle(ButtonStyle.Success);

      const rejectButton = new ButtonBuilder()
        .setCustomId('suggestion_reject')
        .setLabel('❌ Rechazar')
        .setStyle(ButtonStyle.Danger);

      const upvoteButton = new ButtonBuilder()
        .setCustomId('suggestion_upvote')
        .setLabel('👍')
        .setStyle(ButtonStyle.Primary);

      const downvoteButton = new ButtonBuilder()
        .setCustomId('suggestion_downvote')
        .setLabel('👎')
        .setStyle(ButtonStyle.Secondary);

      const adminRow = new ActionRowBuilder<ButtonBuilder>().addComponents(approveButton, rejectButton);
      const voteRow = new ActionRowBuilder<ButtonBuilder>().addComponents(upvoteButton, downvoteButton);

      if (!interaction.channel || !('send' in interaction.channel)) {
        await interaction.editReply('❌ No se puede enviar la sugerencia en este canal.');
        return;
      }

      const message = await interaction.channel.send({
        embeds: [embed],
        components: [voteRow, adminRow],
      });

      await this.prisma.suggestions.create({
        data: {
          messageid: message.id,
          userid: interaction.user.id,
          username: interaction.user.username,
          suggestion: suggestionText,
        },
      });

      await interaction.editReply('✅ ¡Tu sugerencia ha sido enviada!');
      this.logger.log(`💡 Suggestion posted by ${interaction.user.username}`);
    } catch (error) {
      this.logger.error(`Error in suggestion command: ${error.message}`);
      try {
        await interaction.editReply('❌ Error al enviar la sugerencia.');
      } catch {}
    }
  }

  private async handleSuggestionButton(interaction: ButtonInteraction) {
    try {
      const suggestion = await this.prisma.suggestions.findUnique({
        where: { messageid: interaction.message.id },
      });

      if (!suggestion) {
        await interaction.reply({
          content: '❌ Esta sugerencia ya no existe.',
          ephemeral: true,
        });
        return;
      }

      if (interaction.customId === 'suggestion_approve') {
        await this.handleApprove(interaction, suggestion);
      } else if (interaction.customId === 'suggestion_reject') {
        await this.handleReject(interaction, suggestion);
      } else if (interaction.customId === 'suggestion_upvote') {
        await interaction.reply({
          content: '👍 ¡Has votado a favor de esta sugerencia!',
          ephemeral: true,
        });
      } else if (interaction.customId === 'suggestion_downvote') {
        await interaction.reply({
          content: '👎 Has votado en contra de esta sugerencia.',
          ephemeral: true,
        });
      }
    } catch (error) {
      this.logger.error(`Error in suggestion button: ${error.message}`);
      try {
        await interaction.reply({
          content: '❌ Error al procesar la acción.',
          ephemeral: true,
        });
      } catch {}
    }
  }

  private async handleApprove(interaction: ButtonInteraction, suggestion: any) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      await interaction.reply({
        content: '❌ Solo los administradores pueden aprobar sugerencias.',
        ephemeral: true,
      });
      return;
    }

    await this.prisma.suggestions.update({
      where: { id: suggestion.id },
      data: { status: 'approved' },
    });

    const embed = new EmbedBuilder()
      .setColor('#00FF00')
      .setTitle('💡 Sugerencia Aprobada')
      .setDescription(suggestion.suggestion)
      .addFields(
        { name: '👤 Autor', value: suggestion.username, inline: true },
        { name: '📊 Estado', value: '✅ Aprobada', inline: true },
        { name: '👮 Aprobada por', value: interaction.user.username, inline: true }
      )
      .setFooter({ text: `ID: ${suggestion.userid}` })
      .setTimestamp();

    await interaction.message.edit({
      embeds: [embed],
      components: [],
    });

    await interaction.reply({
      content: `✅ Sugerencia aprobada por ${interaction.user.username}`,
      ephemeral: false,
    });

    this.logger.log(`✅ Suggestion ${suggestion.id} approved by ${interaction.user.username}`);
  }

  private async handleReject(interaction: ButtonInteraction, suggestion: any) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      await interaction.reply({
        content: '❌ Solo los administradores pueden rechazar sugerencias.',
        ephemeral: true,
      });
      return;
    }

    await this.prisma.suggestions.update({
      where: { id: suggestion.id },
      data: { status: 'rejected' },
    });

    const embed = new EmbedBuilder()
      .setColor('#FF0000')
      .setTitle('💡 Sugerencia Rechazada')
      .setDescription(suggestion.suggestion)
      .addFields(
        { name: '👤 Autor', value: suggestion.username, inline: true },
        { name: '📊 Estado', value: '❌ Rechazada', inline: true },
        { name: '👮 Rechazada por', value: interaction.user.username, inline: true }
      )
      .setFooter({ text: `ID: ${suggestion.userid}` })
      .setTimestamp();

    await interaction.message.edit({
      embeds: [embed],
      components: [],
    });

    await interaction.reply({
      content: `❌ Sugerencia rechazada por ${interaction.user.username}`,
      ephemeral: false,
    });

    this.logger.log(`❌ Suggestion ${suggestion.id} rejected by ${interaction.user.username}`);
  }
}
