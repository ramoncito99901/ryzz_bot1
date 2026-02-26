import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Client,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  EmbedBuilder,
  StringSelectMenuInteraction,
  ChatInputCommandInteraction,
  PermissionFlagsBits,
} from 'discord.js';

@Injectable()
export class RoleService {
  private readonly logger = new Logger(RoleService.name);

  // Opciones de género (nombres EXACTOS como están en Discord)
  private readonly genderOptions = [
    { id: 'male', name: '👨🏽┆𝙃𝙤𝙢𝙗𝙧𝙚', roleId: 'MALE_ROLE_ID' },
    { id: 'female', name: '👩🏽┆𝙈𝙪𝙟𝙚𝙧', roleId: 'FEMALE_ROLE_ID' },
    { id: 'elle', name: '🏳️‍⚧️┆𝙀𝙡𝙡𝙚', roleId: 'ELLE_ROLE_ID' },
    { id: 'therian', name: '🦊┆𝙏𝙝𝙚𝙧𝙞𝙖𝙣', roleId: 'THERIAN_ROLE_ID' },
    { id: 'furry', name: '🐈┆𝙁𝙪𝙧𝙧𝙮', roleId: 'FURRY_ROLE_ID' },
  ];

  // Opciones de edad (nombres EXACTOS como están en Discord)
  private readonly ageOptions = [
    { id: 'adult', name: '👴🏽┆𝙈𝙖𝙮𝙤𝙧 𝙙𝙚 𝙚𝙙𝙖𝙙', roleId: 'ADULT_ROLE_ID' },
    { id: 'minor', name: '👦🏽┆𝙈𝙚𝙣𝙤𝙧 𝙙𝙚 𝙚𝙙𝙖𝙙', roleId: 'MINOR_ROLE_ID' },
    { id: 'anciano', name: '👴🏽┆𝘼𝙣𝙘𝙞𝙖𝙣𝙤', roleId: 'ANCIANO_ROLE_ID' },
    { id: 'bebe', name: '👶🏻┆𝘽𝙚𝙗𝙚', roleId: 'BEBE_ROLE_ID' },
  ];

  constructor(private configService: ConfigService) {}

  setup(client: Client) {
    client.on('interactionCreate', async (interaction) => {
      try {
        // Comando para mostrar menú de roles
        if (interaction.isChatInputCommand() && interaction.commandName === 'roles') {
          this.logger.log(`📝 /roles command received from ${interaction.user.username}`);
          await this.handleSetupRolesCommand(interaction);
        }

        // Selección de género
        if (interaction.isStringSelectMenu() && interaction.customId === 'gender_role_select') {
          this.logger.log(`🔘 Gender selection received from ${interaction.user.username}`);
          await this.handleGenderSelect(interaction);
        }

        // Selección de edad
        if (interaction.isStringSelectMenu() && interaction.customId === 'age_role_select') {
          this.logger.log(`🔘 Age selection received from ${interaction.user.username}`);
          await this.handleAgeSelect(interaction);
        }
      } catch (error) {
        this.logger.error(`❌ Error in role service interaction handler: ${error.message}`);
      }
    });

    this.logger.log('✅ Role service initialized');
  }

  private async handleSetupRolesCommand(interaction: ChatInputCommandInteraction) {
    const guild = interaction.guild;
    if (!guild) return;

    // Crear el embed
    const embed = new EmbedBuilder()
      .setTitle('🎭 Selección de Roles')
      .setDescription(
        '**Pon con qué cosa te identificas** 🌈\n' +
        '**También si eres un anciano o no** 👴🏽👶🏻\n\n' +
        '━━━━━━━━━━━━━━━━━━━\n\n' +
        '**Género:**\n' +
        this.genderOptions.map(g => g.name).join('\n') +
        '\n\n**Edad:**\n' +
        this.ageOptions.map(a => a.name).join('\n') +
        '\n\n━━━━━━━━━━━━━━━━━━━\n\n' +
        '✨ *Usa los menús de abajo para elegir tus roles*'
      )
      .setColor(0x2B2D31);

    // Menú de género
    const genderMenu = new StringSelectMenuBuilder()
      .setCustomId('gender_role_select')
      .setPlaceholder('Selecciona tu género...')
      .setMinValues(1)
      .setMaxValues(1)
      .addOptions(
        this.genderOptions.map((option) => ({
          label: option.name,
          value: option.id,
        }))
      );

    // Menú de edad
    const ageMenu = new StringSelectMenuBuilder()
      .setCustomId('age_role_select')
      .setPlaceholder('Selecciona tu edad...')
      .setMinValues(1)
      .setMaxValues(1)
      .addOptions(
        this.ageOptions.map((option) => ({
          label: option.name,
          value: option.id,
        }))
      );

    const genderRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(genderMenu);
    const ageRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(ageMenu);

    await interaction.reply({
      embeds: [embed],
      components: [genderRow, ageRow],
    });

    this.logger.log(`Personal roles menu opened by ${interaction.user.tag}`);
  }

  private async handleGenderSelect(interaction: StringSelectMenuInteraction) {
    const guild = interaction.guild;
    const member = interaction.member;

    if (!guild || !member) {
      this.logger.warn('No guild or member in gender select interaction');
      return;
    }

    try {
      await interaction.deferReply({ ephemeral: true });
      this.logger.log('✅ Deferred gender selection reply');
    } catch (deferError) {
      this.logger.error(`Failed to defer reply: ${deferError.message}`);
      return;
    }

    const selectedGender = interaction.values[0];
    this.logger.log(`Selected gender value: ${selectedGender}`);

    try {
      const guildMember = await guild.members.fetch(member.user.id);

      // Quitar roles de género anteriores
      for (const option of this.genderOptions) {
        const roleId = this.configService.get<string>(option.roleId);
        if (roleId && guildMember.roles.cache.has(roleId)) {
          await guildMember.roles.remove(roleId);
          this.logger.log(`Removed previous role: ${option.name}`);
        }
      }

      // Agregar nuevo rol
      const selectedOption = this.genderOptions.find(o => o.id === selectedGender);
      if (selectedOption) {
        const roleId = this.configService.get<string>(selectedOption.roleId);
        
        this.logger.log(`Attempting to assign gender role: ${selectedOption.name}`);
        this.logger.log(`Looking for role ID: ${roleId}`);
        
        if (!roleId) {
          this.logger.error(`Role ID for ${selectedOption.roleId} is not configured in .env`);
          await interaction.editReply({
            content: `❌ El rol **${selectedOption.name}** no está configurado correctamente.`,
          });
          return;
        }

        // Fetch the role from Discord instead of using cache
        let role;
        try {
          role = await guild.roles.fetch(roleId);
          this.logger.log(`Role fetch result: ${role ? role.name : 'NULL'}`);
        } catch (fetchError) {
          this.logger.error(`Failed to fetch role ${roleId}: ${fetchError.message}`);
        }

        if (role) {
          try {
            await guildMember.roles.add(role);
            this.logger.log(`✅ Gender role ${selectedOption.name} assigned to ${interaction.user.tag}`);
            await interaction.editReply({
              content: `✅ Se te ha asignado el rol **${selectedOption.name}**`,
            });
          } catch (addError) {
            this.logger.error(`Failed to add role: ${addError.message}`);
            await interaction.editReply({
              content: `❌ Error al asignar el rol: ${addError.message}`,
            });
          }
        } else {
          this.logger.error(`Role ${roleId} not found in guild`);
          await interaction.editReply({
            content: `❌ El rol **${selectedOption.name}** no existe en el servidor (ID: ${roleId}).`,
          });
        }
      }
    } catch (error) {
      this.logger.error(`Error assigning gender role: ${error.message}`);
      this.logger.error(error.stack);
      try {
        await interaction.editReply({
          content: `❌ Error: ${error.message}`,
        });
      } catch (replyError) {
        this.logger.error(`Failed to send error reply: ${replyError.message}`);
      }
    }
  }

  private async handleAgeSelect(interaction: StringSelectMenuInteraction) {
    const guild = interaction.guild;
    const member = interaction.member;

    if (!guild || !member) {
      this.logger.warn('No guild or member in age select interaction');
      return;
    }

    try {
      await interaction.deferReply({ ephemeral: true });
      this.logger.log('✅ Deferred age selection reply');
    } catch (deferError) {
      this.logger.error(`Failed to defer reply: ${deferError.message}`);
      return;
    }

    const selectedAge = interaction.values[0];
    this.logger.log(`Selected age value: ${selectedAge}`);

    try {
      const guildMember = await guild.members.fetch(member.user.id);

      // Quitar roles de edad anteriores
      for (const option of this.ageOptions) {
        const roleId = this.configService.get<string>(option.roleId);
        if (roleId && guildMember.roles.cache.has(roleId)) {
          await guildMember.roles.remove(roleId);
          this.logger.log(`Removed previous role: ${option.name}`);
        }
      }

      // Agregar nuevo rol
      const selectedOption = this.ageOptions.find(o => o.id === selectedAge);
      if (selectedOption) {
        const roleId = this.configService.get<string>(selectedOption.roleId);
        
        this.logger.log(`Attempting to assign age role: ${selectedOption.name}`);
        this.logger.log(`Looking for role ID: ${roleId}`);
        
        if (!roleId) {
          this.logger.error(`Role ID for ${selectedOption.roleId} is not configured in .env`);
          await interaction.editReply({
            content: `❌ El rol **${selectedOption.name}** no está configurado correctamente.`,
          });
          return;
        }

        // Fetch the role from Discord instead of using cache
        let role;
        try {
          role = await guild.roles.fetch(roleId);
          this.logger.log(`Role fetch result: ${role ? role.name : 'NULL'}`);
        } catch (fetchError) {
          this.logger.error(`Failed to fetch role ${roleId}: ${fetchError.message}`);
        }

        if (role) {
          try {
            await guildMember.roles.add(role);
            this.logger.log(`✅ Age role ${selectedOption.name} assigned to ${interaction.user.tag}`);
            await interaction.editReply({
              content: `✅ Se te ha asignado el rol **${selectedOption.name}**`,
            });
          } catch (addError) {
            this.logger.error(`Failed to add role: ${addError.message}`);
            await interaction.editReply({
              content: `❌ Error al asignar el rol: ${addError.message}`,
            });
          }
        } else {
          this.logger.error(`Role ${roleId} not found in guild`);
          await interaction.editReply({
            content: `❌ El rol **${selectedOption.name}** no existe en el servidor (ID: ${roleId}).`,
          });
        }
      }
    } catch (error) {
      this.logger.error(`Error assigning age role: ${error.message}`);
      this.logger.error(error.stack);
      try {
        await interaction.editReply({
          content: `❌ Error: ${error.message}`,
        });
      } catch (replyError) {
        this.logger.error(`Failed to send error reply: ${replyError.message}`);
      }
    }
  }
}
