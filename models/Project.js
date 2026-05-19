const mongoose = require("mongoose");

// Схема для этапа (расширенная)
const stageSchema = new mongoose.Schema({
  id: { type: Number, required: true },
  name: { type: String, required: true },
  amount: { type: String, default: null }, // Общая стоимость этапа
  advanceAmount: { type: String, default: null }, // Аванс по этапу
  advanceIsPaid: { type: Boolean, default: false }, // Оплачен ли аванс этапа
  finalAmount: { type: String, default: null }, // Финальная оплата этапа
  finalIsPaid: { type: Boolean, default: false }, // Оплачена ли финальная часть
});

// Схема для аванса
const advanceSchema = new mongoose.Schema({
  id: { type: Number, required: true },
  name: { type: String, required: true },
  amount: { type: String, default: null },
  isPaid: { type: Boolean, default: false },
  type: {
    type: String,
    enum: ["main", "additional", "consultations"],
    default: "main",
  },
});

// Схема для ежемесячных консультаций
const consultationMonthlySchema = new mongoose.Schema({
  month: { type: String, required: true },
  amount: { type: String, default: null },
  isPaid: { type: Boolean, default: false },
  date: { type: String, default: null },
});

// Основная схема проекта
const projectSchema = new mongoose.Schema(
  {
    project: {
      type: String,
      required: [true, "Project name is required"],
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    totalBalance: {
      type: String,
      default: "0",
    },
    details: {
      contractCost: { type: String, default: null },
      additionalAgreementCost: { type: String, default: null },
      consultationsCost: { type: String, default: null },
      consultationsMonthly: [consultationMonthlySchema],
      stages: [stageSchema],
      finalPayment: { type: String, default: null },
      finalPaymentIsPaid: { type: Boolean, default: false },
      advances: [advanceSchema],
    },
  },
  {
    timestamps: true,
  },
);

// Индексы для быстрого поиска
projectSchema.index({ project: "text" });
projectSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Project", projectSchema);
