# Farmvilla Agent 🌾

Farmvilla Agent is a cutting-edge, real-time multimodal AI assistant designed for the agricultural ecosystem. Built using the **Gemini Live API**, it allows users to interact naturally through voice, vision, and data analysis to optimize farming operations, investments, and education.

## 🚀 Key Features

- **Real-Time Voice Chat**: Powered by Gemini 2.5 Flash, featuring low-latency, interruptible conversations.
- **Vision-Enabled Analysis**: Capture photos of crops or upload reports for instant AI diagnosis and summarization.
- **Specialized Personas**:
  - **Farmer**: Practical field management and pest control.
  - **Investor**: Financial metrics and interactive ROI charts.
  - **Professional**: Technical agronomy and supply chain logistics.
  - **Student**: Simplified agricultural education.
- **Location Awareness**: Provides localized advice based on GPS coordinates.
- **Interactive Data Visualization**: Dynamic charts for yield and profit analysis.

## 🛠️ Tech Stack

- **AI**: Google Gemini API (Live API & Flash 3)
- **Frontend**: React 19, TypeScript, Tailwind CSS
- **Charts**: Recharts
- **Build Tool**: Vite
- **Deployment**: Google Cloud Run

## 📋 Prerequisites

- Node.js (v18+)
- A Google Gemini API Key (Get one at [Google AI Studio](https://aistudio.google.com/))

## ⚙️ Setup Instructions

1. **Clone the repository**:
   ```bash
   git clone <your-repo-url>
   cd farmvilla-agent
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure Environment Variables**:
   Create a `.env` file in the root directory and add your Gemini API key:
   ```env
   GEMINI_API_KEY=your_api_key_here
   ```

4. **Run the development server**:
   ```bash
   npm run dev
   ```

## 🧪 How to Test (Judge's Guide)

To experience the full capabilities of Farmvilla Agent, follow these steps:

### 1. Select a Role
Upon launching, choose a role (e.g., **Farmer** or **Investor**). This tailors the agent's personality and instructions.

### 2. Start a Live Session
- Click the **"Live Session"** button.
- Grant microphone permissions.
- **Test Interruption**: Start talking while the agent is responding. Notice how it stops immediately to listen to you, just like a human conversation.
- Ask: *"What are the best crops for my current location?"*

### 3. Use Vision Analysis
- Click the **Camera icon** 📸.
- Take a photo of a plant (or any object for testing).
- Click **"Go"** to analyze. The agent will identify the object and provide agricultural context based on your selected role.

### 4. Test Data Visualization (Investor Mode)
- Switch to the **Investor** role via the sidebar.
- Start a Live Session and say: *"Give me a yield and profit analysis for Corn, Wheat, and Soybeans."*
- The agent will generate a JSON response that the UI automatically renders into an **interactive bar chart**.

### 5. File Upload
- Click the **Paperclip icon** 📎.
- Upload an image or text file.
- The agent will process the file and provide a summary or analysis.

---

Built with ❤️ for the Agriculture Community.
