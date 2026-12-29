/** The whole promise, shown before first use and again in Settings. The website says the same. */
export function PrivacyText() {
  return (
    <div className="prose">
      <p>
        <strong>On this device:</strong> your resume, answers, saved jobs and API key. There is no
        Slayply account or server, and no tracking.
      </p>
      <p>
        <strong>To the AI provider you choose, with your key or through local Codex:</strong> your
        resume's text when it is read, without your contact details. For each application: the job
        post, the form's open questions, and the facts and preferences in your profile, which
        include your name, city, work history and any writing sample you added.
      </p>
      <p>
        <strong>Never sent to the AI:</strong> your email, phone, address, links, current pay, and
        your answers to personal and legal questions. They go straight from this device into the
        form.
      </p>
      <p>
        <strong>On the page:</strong> Slayply reads and fills a page only when you click it. It
        never presses submit and never touches a captcha. Some forms save what is typed before you
        submit.
      </p>
      <p>
        The local Codex connection sends requests to your Codex provider. Your provider's own terms
        cover what it keeps. Google may use what is sent with a free Gemini key to improve its
        products, so use a paid key for real applications.
      </p>
    </div>
  );
}
