export type LegalSection = {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
};

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    "heading": "1. Information we collect and process",
    "paragraphs": [
      "StudyStation processes information you enter or upload to provide your personalized learning environment. This includes account details, academic profile information (such as your university, programme, and study preferences), course details, lecture recordings, transcripts, AI-generated study notes, flashcards, practice quizzes, and planner calendar entries.",
      "We collect only the minimum information necessary to operate your personal study workspace and facilitate collaborative study groups."
    ]
  },
  {
    "heading": "2. Google OAuth user data (Google Sign-In)",
    "paragraphs": [
      "When you sign in or register with StudyStation using Google Sign-In, we request access to basic, non-sensitive Google profile scopes (openid, email, profile). Specifically, StudyStation accesses and processes:"
    ],
    "bullets": [
      "Your verified primary Google email address (used for secure account authentication, login identification, and critical notifications).",
      "Your display name and profile picture URL (used to personalize your workspace and identify you in joined study groups).",
      "Your unique Google Account User ID (used to link your StudyStation account with your authenticated Google identity)."
    ]
  },
  {
    "heading": "3. How we use your Google user data",
    "paragraphs": [
      "Your Google account information is strictly used for the purpose of authenticating your identity, creating and securing your StudyStation account, and displaying your profile within your private study space.",
      "We do NOT use Google user data for advertising, sponsored listings, commercial profiling, or marketing campaigns. We do NOT use, train, or tune generalized machine learning or AI models with your personal Google account data."
    ]
  },
  {
    "heading": "4. Google API Services User Data Policy (Limited Use)",
    "paragraphs": [
      "Contact studystation.support@gmail.com.",
      "We do not sell, rent, monetize, or transfer your Google user data to data brokers or advertising networks under any circumstances."
    ]
  },
  {
    "heading": "5. Service providers & data sharing",
    "paragraphs": [
      "StudyStation relies on vetted infrastructure service providers strictly to deliver core platform services:"
    ],
    "bullets": [
      "Supabase: Provides PostgreSQL database hosting, authentication token verification, and private cloud storage (with Row Level Security and encryption in transit and at rest).",
      "AI & Transcription Providers: When you trigger lecture transcription or AI Study Lab tools, uploaded media or lecture text is sent to the configured provider (such as Groq, OpenRouter, or Google Gemini) strictly for processing and note generation under enterprise data protection terms.",
      "Jitsi Meet: Powering prototype peer study calls. StudyStation authorizes group members before issuing room IDs, but external meeting providers process real-time call media according to their public service terms."
    ]
  },
  {
    "heading": "6. Data retention and account controls",
    "paragraphs": [
      "Your personal information, course materials, notes, and Google account details are retained only for as long as your StudyStation account remains active.",
      "When you delete items (such as a lecture, transcript, or course), they and their associated study materials are immediately removed from your active database records and private cloud storage buckets."
    ]
  },
  {
    "heading": "7. User data deletion & revoking Google access",
    "paragraphs": [
      "You have complete control over your account and personal data at all times:"
    ],
    "bullets": [
      "Contact studystation.support@gmail.com.",
      "Contact studystation.support@gmail.com.",
      "Contact studystation.support@gmail.com."
    ]
  },
  {
    "heading": "8. Security and communications",
    "paragraphs": [
      "We implement industry-standard security safeguards, including HTTPS TLS encryption in transit, cryptographic password hashing, signed storage URLs with expiration, and database Row Level Security (RLS) ensuring students can only access their authorized workspace and joined study groups.",
      "Contact studystation.support@gmail.com."
    ]
  }
];

export const TERMS_SECTIONS: LegalSection[] = [
  {
    "heading": "1. Agreement to terms",
    "paragraphs": [
      "By creating an account, signing in with Google, or accessing StudyStation, you agree to comply with and be legally bound by these Terms of Service. If you do not agree to these terms, please discontinue using StudyStation.",
      "You must be at least 13 years old (or the age of majority in your jurisdiction) to use StudyStation."
    ]
  },
  {
    "heading": "2. Account registration and Google authentication",
    "paragraphs": [
      "You may register an account using your email address or through supported third-party identity providers such as Google Sign-In.",
      "When using Google Sign-In, you authorize StudyStation to verify your identity using the basic profile information provided by Google. You are responsible for safeguarding your credentials and for all activities that occur under your account."
    ]
  },
  {
    "heading": "3. User content and ownership",
    "paragraphs": [
      "You retain full intellectual property ownership of the lecture audio, video, notes, and study materials you upload or generate on StudyStation.",
      "You grant StudyStation a limited, non-exclusive license solely to host, process, transcribe, and format your content as necessary to provide study tools to you and any collaborative groups you explicitly join.",
      "You must possess all necessary rights and academic permissions to upload, record, or transcribe any educational materials. Do not upload materials that violate copyright, confidentiality, or privacy laws."
    ]
  },
  {
    "heading": "4. AI tools and academic integrity",
    "paragraphs": [
      "AI-generated summaries, flashcards, quizzes, and study suggestions are created by automated language models. While designed to assist student revision, AI outputs may occasionally contain inaccuracies or omissions.",
      "AI study tools are intended to complement, not replace, primary coursework, textbook study, and instructor guidance. Students are responsible for verifying study content against official curriculum resources."
    ]
  },
  {
    "heading": "5. Third-party integrations",
    "paragraphs": [
      "StudyStation integrates with third-party providers including Google (for authentication), Supabase (for database hosting and storage), and speech-to-text / AI inference providers. Your use of third-party features is subject to the respective provider’s terms and acceptable use policies."
    ]
  },
  {
    "heading": "6. Account termination and data deletion",
    "paragraphs": [
      "You have the right to terminate your account and request complete deletion of your personal data at any time via in-app account settings or by contacting studystation.support@gmail.com.",
      "StudyStation reserves the right to suspend or terminate accounts that violate these terms, compromise system security, or engage in abusive or unlawful behavior."
    ]
  },
  {
    "heading": "7. Contact and support",
    "paragraphs": [
      "Contact studystation.support@gmail.com."
    ]
  }
];
