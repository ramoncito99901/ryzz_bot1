import { Injectable, Logger } from '@nestjs/common';
import {
  Client,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuInteraction,
  ChatInputCommandInteraction,
  PermissionFlagsBits,
} from 'discord.js';

@Injectable()
export class GameRolesService {
  private readonly logger = new Logger(GameRolesService.name);

  // Configuración de juegos con emojis
  private readonly games = [
    { id: 'valorant', name: 'Valorant', emoji: '🎯', color: 0xFF4655 },
    { id: 'fortnite', name: 'Fortnite', emoji: '🏝️', color: 0x9D4DFF },
    { id: 'roblox', name: 'Roblox', emoji: '🧱', color: 0xE2231A },
    { id: 'gta5', name: 'GTA 5', emoji: '🚗', color: 0x5FA55A },
  ];

  setup(client: Client) {
    client.on('interactionCreate', async (interaction) => {
      // Comando para mostrar menú de roles de juegos
      if (interaction.isChatInputCommand() && interaction.commandName === 'setup-games') {
        await this.handleSetupGamesCommand(interaction);
      }

      // Selección del menú de juegos
      if (interaction.isStringSelectMenu() && interaction.customId === 'game_roles_select') {
        await this.handleGameRoleSelect(interaction);
      }
    });

    this.logger.log('🎮 Game roles service initialized');
  }

  private async handleSetupGamesCommand(interaction: ChatInputCommandInteraction) {
    // Verificar permisos de administrador
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      await interaction.reply({
        content: '❌ Solo los administradores pueden configurar el menú de juegos.',
        ephemeral: true,
      });
      return;
    }

    // Verificar y crear roles si no existen
    const guild = interaction.guild;
    if (!guild) return;

    const createdRoles: string[] = [];
    for (const game of this.games) {
      let role = guild.roles.cache.find(
        (r) => r.name.toLowerCase() === game.name.toLowerCase()
      );

      if (!role) {
        try {
          role = await guild.roles.create({
            name: game.name,
            color: game.color,
            reason: 'Auto-created by Ryzz Bot for game roles',
          });
          createdRoles.push(game.name);
          this.logger.log(`Created role: ${game.name}`);
        } catch (error) {
          this.logger.error(`Failed to create role ${game.name}:`, error);
        }
      }
    }

    // Crear el embed estilo imagen
    const embed = new EmbedBuilder()
      .setTitle('🎮  Seleccioná tu rol')
      .setDescription(
        'Toca la reacción correspondiente para obtener el rol del juego que jugas.\n' +
        'Podes elegir más de uno si jugas varios ✨👇\n\n' +
        this.games.map(g => `${g.emoji}  ${g.name}`).join('\n')
      )
      .setColor(0x2B2D31); // Color oscuro como en la imagen

    // Crear el menú de selección
    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId('game_roles_select')
      .setPlaceholder('Selecciona un rol...')
      .setMinValues(0)
      .setMaxValues(this.games.length)
      .addOptions(
        this.games.map((game) => ({
          label: game.name,
          value: game.id,
          emoji: game.emoji,
        }))
      );

    const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(selectMenu);

    // Enviar mensaje normal (no reply efímero) para que quede permanente
    await interaction.reply({
      embeds: [embed],
      components: [row],
    });

    if (createdRoles.length > 0) {
      await interaction.followUp({
        content: `✅ Se crearon automáticamente los siguientes roles: **${createdRoles.join(', ')}**`,
        ephemeral: true,
      });
    }

    this.logger.log(`Game roles menu set up by ${interaction.user.tag}`);
  }

  private async handleGameRoleSelect(interaction: StringSelectMenuInteraction) {
    const guild = interaction.guild;
    const member = interaction.member;

    if (!guild || !member) return;

    await interaction.deferReply({ ephemeral: true });

    const selectedGames = interaction.values; // IDs de juegos seleccionados
    const addedRoles: string[] = [];
    const removedRoles: string[] = [];

    try {
      // Obtener el miembro actual
      const guildMember = await guild.members.fetch(member.user.id);

      for (const game of this.games) {
        const role = guild.roles.cache.find(
          (r) => r.name.toLowerCase() === game.name.toLowerCase()
        );

        if (!role) continue;

        const hasRole = guildMember.roles.cache.has(role.id);
        const shouldHaveRole = selectedGames.includes(game.id);

        if (shouldHaveRole && !hasRole) {
          // Agregar rol
          await guildMember.roles.add(role);
          addedRoles.push(`${game.emoji} ${game.name}`);
        } else if (!shouldHaveRole && hasRole) {
          // Quitar rol
          await guildMember.roles.remove(role);
          removedRoles.push(`${game.emoji} ${game.name}`);
        }
      }

      // Construir respuesta
      let response = '';
      if (addedRoles.length > 0) {
        response += `✅ **Roles agregados:**\n${addedRoles.join('\n')}\n\n`;
      }
      if (removedRoles.length > 0) {
        response += `❌ **Roles removidos:**\n${removedRoles.join('\n')}\n\n`;
      }
      if (addedRoles.length === 0 && removedRoles.length === 0) {
        response = '👍 No hubo cambios en tus roles de juegos.';
      } else {
        response += '¡Listo! Ahora podrás ver a otros jugadores con los mismos roles.';
      }

      await interaction.editReply({ content: response });

      this.logger.log(
        `Game roles updated for ${interaction.user.tag}: +[${addedRoles.join(', ')}] -[${removedRoles.join(', ')}]`
      );
    } catch (error) {
      this.logger.error('Error updating game roles:', error);
      await interaction.editReply({
        content: '❌ Hubo un error al actualizar tus roles. Contacta a un administrador.',
      });
    }
  }
}
