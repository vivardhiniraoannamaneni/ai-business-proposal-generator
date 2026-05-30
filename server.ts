import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";

dotenv.config();

const app = express();
const PORT = 3000;

// Initialize Google Gemini SDK
const geminiApiKey = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({
  apiKey: geminiApiKey || "MOCK_KEY", // Handle missing key gracefully during startup/dev
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Middleware to parse incoming request bodies
app.use(express.json({ limit: "15mb" }));

// Dedicated API endpoint for AI business proposal generation
app.post("/api/generate-proposal", async (req, res) => {
  try {
    const {
      industry,
      requirement,
      budget,
      timeline,
      company = "",
      client = "",
      tone = "professional",
      specialInstructions = "",
      additionalSections = [],
    } = req.body;

    if (!industry || !requirement || !budget || !timeline) {
      res.status(400).json({
        error: "Missing mandatory fields. Industry, requirement, budget, and timeline are required.",
      });
      return;
    }

    if (!geminiApiKey) {
      res.status(500).json({
        error: "GEMINI_API_KEY is not configured in the server environment. Please set it in Settings > Secrets.",
      });
      return;
    }

    // Dynamic prompt with detailed visual layout and wordcount requirements
    const prompt = `
Generate a professional, client-ready, and highly persuasive business proposal based on these inputs:
- Client Industry: ${industry}
- Project Core Requirement: ${requirement}
- Stated Budget/Ref: ${budget}
- Stated Timeline: ${timeline}
${company ? `- Vendor/Proposer Company Name: ${company}` : ""}
${client ? `- Client/Target Company Name: ${client}` : ""}
- Overall Tone: ${tone}
${specialInstructions ? `- Special User Guidelines/Focuses: ${specialInstructions}` : ""}
${additionalSections.length > 0 ? `- Custom Additional Sections Requested: ${additionalSections.join(", ")}` : ""}

Draft a master proposal in professional English, optimized for the specified industry (e.g., using relevant vocabulary and technical expectations).
Ensure the proposal contains exactly 10 distinct logical components. Under "fullProposalMarkdown", combine these to form a seamless markdown document.

Below is the required schema for the JSON response. Deliver the final response as a JSON object adhering exactly to this structure:
`;

    // Strict schema to extract structured components to enable editable interactive tabs, checklists, timelines, and budget visualization
    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: "An elegant, bespoke title for the business proposal, tailored to the project.",
        },
        executiveSummary: {
          type: Type.STRING,
          description: "Concise executive summary. Frame the client's high-level opportunity and our ultimate approach. (around 100-150 words)",
        },
        understandingRequirements: {
          type: Type.STRING,
          description: "Detailed description of client needs, core goals, and the challenges we solve. (around 100-150 words)",
        },
        proposedSolution: {
          type: Type.STRING,
          description: "Detailed description of the innovative technical or strategic solution, methodology, and direct approach. (around 150 words)",
        },
        scopeOfWork: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "An exhaustive array of logical items, tasks, and deliverables to generate an interactive checklist.",
        },
        timeline: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              phase: { type: Type.STRING, description: "Milestone or phase name, e.g., 'Phase 1: Discovery & Architecture'" },
              duration: { type: Type.STRING, description: "Phase duration, e.g., '2 Weeks' or 'Month 1'" },
              deliverables: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Sub-deliverables or actions belonging to this phase."
              }
            },
            required: ["phase", "duration", "deliverables"]
          },
          description: "Sequential breakdown of phases to feed a native visual timeline block."
        },
        budget: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              item: { type: Type.STRING, description: "Budget category or deliverable, e.g., 'Development & Execution'" },
              cost: { type: Type.NUMBER, description: "Numerical cost allocated, estimated intelligently based on the stated budget budget of " + budget },
              percentage: { type: Type.NUMBER, description: "Percentage of total budget, e.g., 40. Ensure all items sum up to 100." },
              description: { type: Type.STRING, description: "Short rationale or breakdown of what is included in this category." }
            },
            required: ["item", "cost", "percentage", "description"]
          },
          description: "A professional line-item budget breakdown matching the client's stated budget constraint."
        },
        benefits: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Core business benefits (e.g., efficiency, ROI, cost reduction, modern tech stack)."
        },
        assumptions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Key assumptions and client/vendor dependencies required for project success."
        },
        termsAndConditions: {
          type: Type.STRING,
          description: "Standard professional terms, payment milestone structures, SLA agreements, and liability definitions adjusted for this cost scale.",
        },
        nextSteps: {
          type: Type.STRING,
          description: "Clear next steps, call-to-action, approval signatures, and contact details.",
        },
        industryRecommendations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: "Suggested future service / up-sell item appropriate for this industry." },
              benefit: { type: Type.STRING, description: "The benefit of this recommended enhancement." }
            },
            required: ["title", "benefit"]
          },
          description: "Bespoke added value recommendations that can be offered for post-launch phases."
        },
        suggestedBranding: {
          type: Type.OBJECT,
          properties: {
            primaryColor: { type: Type.STRING, description: "Hex code for a professional color aligning with this industry, e.g., corporate deep blue (#1E3A8A) or modern tech carbon (#1F2937)." },
            secondaryColor: { type: Type.STRING, description: "Hex code of complementary color." },
            vibe: { type: Type.STRING, description: "Vibe description, e.g. Minimalist, High-Tech, Corporate, Warm, Creative." }
          },
          required: ["primaryColor", "secondaryColor", "vibe"]
        },
        fullProposalMarkdown: {
          type: Type.STRING,
          description: "A beautiful, complete, unified markdown string containing all the sections formatted beautifully with elegant headings, tables, list items, and spacing. This is directly exportable.",
        }
      },
      required: [
        "title",
        "executiveSummary",
        "understandingRequirements",
        "proposedSolution",
        "scopeOfWork",
        "timeline",
        "budget",
        "benefits",
        "assumptions",
        "termsAndConditions",
        "nextSteps",
        "industryRecommendations",
        "suggestedBranding",
        "fullProposalMarkdown"
      ]
    };

    // Run Gemini generation (Basic text generation + structured output)
    const geminiResponse = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: `You are an elite, senior business development consultant and expert proposal engineer.
You excel at drafting formal, highly compelling, client-ready proposals.
Acknowledge all user constraints, budget, and timelines, scaling the scope and budget breakdown table intelligently.
Make sure the total combined output matches standard corporate language. Avoid flowery generic text. Offer precise solutions.`,
        responseMimeType: "application/json",
        responseSchema: responseSchema,
        temperature: 0.7,
      },
    });

    const proposalText = geminiResponse.text;
    if (!proposalText) {
      throw new Error("Gemini returned an empty response.");
    }

    const proposalJson = JSON.parse(proposalText);
    res.json(proposalJson);

  } catch (error: any) {
    console.error("AI Generation Error: ", error);
    res.status(500).json({
      error: "An unexpected error occurred while generating your proposal. " + (error.message || ""),
    });
  }
});

// Configure Vite middleware or production build output serving
async function setupViteServer() {
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in development mode with Vite middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in production mode serving built static assets...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AI Proposal Generator server successfully running on port http://0.0.0.0:${PORT}`);
  });
}

setupViteServer();
