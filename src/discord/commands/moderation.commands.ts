import { SlashCommandBuilder } from 'discord.js';

export const moderationCommands = [
  new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Dar una advertencia a un usuario')
    .addUserOption(option =>
      option
        .setName('usuario')
        .setDescription('Usuario a advertir')
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName('razon')
        .setDescription('Razón de la advertencia')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('Ver advertencias de un usuario')
    .addUserOption(option =>
      option
        .setName('usuario')
        .setDescription('Usuario a consultar')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('unwarn')
    .setDescription('Quitar la última advertencia de un usuario')
    .addUserOption(option =>
      option
        .setName('usuario')
        .setDescription('Usuario')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Crear un sorteo')
    .addStringOption(option =>
      option
        .setName('duracion')
        .setDescription('Duración del sorteo (ej: 30s, 5m, 1h, 2d)')
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName('premio')
        .setDescription('Premio del sorteo')
        .setRequired(true)
    )
    .addIntegerOption(option =>
      option
        .setName('ganadores')
        .setDescription('Número de ganadores (por defecto: 1)')
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(10)
    ),

  new SlashCommandBuilder()
    .setName('sugerencia')
    .setDescription('Enviar una sugerencia')
    .addStringOption(option =>
      option
        .setName('texto')
        .setDescription('Tu sugerencia')
        .setRequired(true)
        .setMaxLength(1000)
    ),
];
