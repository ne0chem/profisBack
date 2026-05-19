const express = require("express");
const router = express.Router();
const Project = require("../models/Project");

// Вспомогательные функции
function parseNumber(value) {
  if (!value) return 0;
  if (typeof value !== "string") return 0;
  const numStr = value.toString().replace(/\s/g, "");
  const num = Number(numStr);
  return isNaN(num) ? 0 : num;
}

function formatNumber(value) {
  if (!value) return "0";
  const num = typeof value === "number" ? value : parseNumber(value);
  if (isNaN(num) || num === 0) return "0";
  return num.toLocaleString("ru-RU");
}

// Функция пересчёта остатка
function calculateBalance(details) {
  // 1. Общая сумма проекта
  const contractAmount = parseNumber(details.contractCost);
  const additionalAmount = parseNumber(details.additionalAgreementCost);
  const consultationsAmount = (details.consultationsMonthly || []).reduce(
    (sum, c) => sum + parseNumber(c.amount),
    0,
  );
  const totalContract = contractAmount + additionalAmount + consultationsAmount;

  // 2. Оплаченные общие авансы
  const paidAdvances = (details.advances || [])
    .filter((a) => a.isPaid && a.amount)
    .reduce((sum, a) => sum + parseNumber(a.amount), 0);

  // 3. Оплаченные этапы (аванс этапа + финальная часть этапа)
  const paidStages = (details.stages || []).reduce((sum, stage) => {
    let stagePaid = 0;
    if (stage.advanceIsPaid && stage.advanceAmount) {
      stagePaid += parseNumber(stage.advanceAmount);
    }
    if (stage.finalIsPaid && stage.finalAmount) {
      stagePaid += parseNumber(stage.finalAmount);
    }
    return sum + stagePaid;
  }, 0);

  // 4. Оплаченные консультации
  const paidConsultations = (details.consultationsMonthly || [])
    .filter((c) => c.isPaid && c.amount)
    .reduce((sum, c) => sum + parseNumber(c.amount), 0);

  // 5. Финальная оплата (только для проектов без этапов)
  const hasStages = (details.stages || []).some(
    (s) => parseNumber(s.amount) > 0,
  );
  const paidFinalPayment =
    !hasStages && details.finalPaymentIsPaid && details.finalPayment
      ? parseNumber(details.finalPayment)
      : 0;

  const totalPaid =
    paidAdvances + paidStages + paidConsultations + paidFinalPayment;
  const balance = totalContract - totalPaid;

  return balance > 0 ? balance : 0;
}

// GET все проекты
router.get("/", async (req, res) => {
  try {
    const projects = await Project.find().sort({ createdAt: -1 });
    res.json({ success: true, data: projects });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET один проект
router.get("/:id", async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res
        .status(404)
        .json({ success: false, message: "Project not found" });
    }
    res.json({ success: true, data: project });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST создать проект
router.post("/", async (req, res) => {
  try {
    const projectData = req.body;

    // Убеждаемся, что все необходимые поля есть
    if (!projectData.details.consultationsMonthly) {
      projectData.details.consultationsMonthly = [];
    }
    if (!projectData.details.stages) {
      projectData.details.stages = [];
    }
    if (!projectData.details.advances) {
      projectData.details.advances = [];
    }

    const balance = calculateBalance(projectData.details);
    projectData.totalBalance = formatNumber(balance);

    const project = new Project(projectData);
    await project.save();
    res.status(201).json({ success: true, data: project });
  } catch (error) {
    console.error("Error creating project:", error);
    res.status(400).json({ success: false, message: error.message });
  }
});

// PUT обновить проект
router.put("/:id", async (req, res) => {
  try {
    const projectData = req.body;

    if (!projectData.details.consultationsMonthly) {
      projectData.details.consultationsMonthly = [];
    }
    if (!projectData.details.stages) {
      projectData.details.stages = [];
    }

    const balance = calculateBalance(projectData.details);
    projectData.totalBalance = formatNumber(balance);

    const project = await Project.findByIdAndUpdate(
      req.params.id,
      projectData,
      { new: true, runValidators: true },
    );
    if (!project) {
      return res
        .status(404)
        .json({ success: false, message: "Project not found" });
    }
    res.json({ success: true, data: project });
  } catch (error) {
    console.error("Error updating project:", error);
    res.status(400).json({ success: false, message: error.message });
  }
});

// PATCH обновить аванс этапа
router.patch("/:id/stage/:stageId/advance", async (req, res) => {
  try {
    const { id, stageId } = req.params;
    const { isPaid } = req.body;

    const project = await Project.findById(id);
    if (!project) {
      return res
        .status(404)
        .json({ success: false, message: "Project not found" });
    }

    // Ищем этап по полю id (числовому), а не по _id MongoDB
    const stageIndex = project.details.stages.findIndex(
      (s) => s.id === parseInt(stageId),
    );

    if (stageIndex === -1) {
      return res
        .status(404)
        .json({ success: false, message: "Stage not found" });
    }

    project.details.stages[stageIndex].advanceIsPaid = isPaid;
    const balance = calculateBalance(project.details);
    project.totalBalance = formatNumber(balance);

    await project.save();
    res.json({ success: true, data: project });
  } catch (error) {
    console.error("Error updating stage advance:", error);
    res.status(400).json({ success: false, message: error.message });
  }
});

// PATCH обновить финальную оплату этапа
router.patch("/:id/stage/:stageId/final", async (req, res) => {
  try {
    const { id, stageId } = req.params;
    const { isPaid } = req.body;

    const project = await Project.findById(id);
    if (!project) {
      return res
        .status(404)
        .json({ success: false, message: "Project not found" });
    }

    // Ищем этап по полю id (числовому), а не по _id MongoDB
    const stageIndex = project.details.stages.findIndex(
      (s) => s.id === parseInt(stageId),
    );

    if (stageIndex === -1) {
      return res
        .status(404)
        .json({ success: false, message: "Stage not found" });
    }

    project.details.stages[stageIndex].finalIsPaid = isPaid;
    const balance = calculateBalance(project.details);
    project.totalBalance = formatNumber(balance);

    await project.save();
    res.json({ success: true, data: project });
  } catch (error) {
    console.error("Error updating stage final:", error);
    res.status(400).json({ success: false, message: error.message });
  }
});

// PATCH обновить статус аванса (общий)
router.patch("/:id/advance/:advanceId", async (req, res) => {
  try {
    const { id, advanceId } = req.params;
    const { isPaid } = req.body;

    const project = await Project.findById(id);
    if (!project) {
      return res
        .status(404)
        .json({ success: false, message: "Project not found" });
    }

    // Ищем аванс по полю id (числовому)
    const advanceIndex = project.details.advances.findIndex(
      (a) => a.id === parseInt(advanceId),
    );

    if (advanceIndex === -1) {
      return res
        .status(404)
        .json({ success: false, message: "Advance not found" });
    }

    project.details.advances[advanceIndex].isPaid = isPaid;
    const balance = calculateBalance(project.details);
    project.totalBalance = formatNumber(balance);

    await project.save();
    res.json({ success: true, data: project });
  } catch (error) {
    console.error("Error updating advance:", error);
    res.status(400).json({ success: false, message: error.message });
  }
});

// PATCH обновить статус консультации
router.patch("/:id/consultation/:monthIndex", async (req, res) => {
  try {
    const { id, monthIndex } = req.params;
    const { isPaid, date } = req.body;

    const project = await Project.findById(id);
    if (!project) {
      return res
        .status(404)
        .json({ success: false, message: "Project not found" });
    }

    const index = parseInt(monthIndex);
    if (index >= project.details.consultationsMonthly.length) {
      return res
        .status(404)
        .json({ success: false, message: "Consultation month not found" });
    }

    project.details.consultationsMonthly[index].isPaid = isPaid;
    if (date) {
      project.details.consultationsMonthly[index].date = date;
    }

    const balance = calculateBalance(project.details);
    project.totalBalance = formatNumber(balance);

    await project.save();
    res.json({ success: true, data: project });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// PATCH обновить все консультации
router.patch("/:id/consultations", async (req, res) => {
  try {
    const { id } = req.params;
    const { consultationsMonthly } = req.body;

    const project = await Project.findById(id);
    if (!project) {
      return res
        .status(404)
        .json({ success: false, message: "Project not found" });
    }

    project.details.consultationsMonthly = consultationsMonthly;
    const totalConsultations = consultationsMonthly.reduce(
      (sum, c) => sum + parseNumber(c.amount),
      0,
    );
    project.details.consultationsCost = formatNumber(totalConsultations);

    const balance = calculateBalance(project.details);
    project.totalBalance = formatNumber(balance);

    await project.save();
    res.json({ success: true, data: project });
  } catch (error) {
    console.error("Error updating consultations:", error);
    res.status(400).json({ success: false, message: error.message });
  }
});

// PATCH обновить статус финальной оплаты (для проектов без этапов)
router.patch("/:id/final-payment", async (req, res) => {
  try {
    const { id } = req.params;
    const { isPaid } = req.body;

    const project = await Project.findById(id);
    if (!project) {
      return res
        .status(404)
        .json({ success: false, message: "Project not found" });
    }

    project.details.finalPaymentIsPaid = isPaid;
    const balance = calculateBalance(project.details);
    project.totalBalance = formatNumber(balance);

    await project.save();
    res.json({ success: true, data: project });
  } catch (error) {
    console.error("Error updating final payment:", error);
    res.status(400).json({ success: false, message: error.message });
  }
});

// DELETE проект
router.delete("/:id", async (req, res) => {
  try {
    const project = await Project.findByIdAndDelete(req.params.id);
    if (!project) {
      return res
        .status(404)
        .json({ success: false, message: "Project not found" });
    }
    res.json({ success: true, message: "Project deleted successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
