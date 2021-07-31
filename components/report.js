import React, { useState } from 'react';
import { getActiveClient } from 'observables/clients';

function isEscapeKey(event) {
  return event.keyCode === 27;
}

function isEnterFocused(event) {
  return event?.target?.focused && event.keyCode === 13;
}

const ReportModal = ({ closeModal }) => {
  const [reportStatus, setReportStatus] = useState();

  function onEscapeClick(event) {
    if (!isEscapeKey(event) || isEnterFocused) return;
    closeModal();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const data = new FormData(event.target);
    const content = data.get('content');

    getActiveClient().subscribe(async (activeClient) => {
      if (content) {
        await fetch('https://vapi.veltpvp.com/api/report', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          data: JSON.stringify({
            report: content,
            uuid: activeClient ? activeClient.uuid : null,
            date: new Date().toDateString(),
          }),
        })
          .then((res) => res.json())
          .then(() => {
            document.getElementById('reportForm').reset();
            setReportStatus('success');

            setTimeout(() => {
              setReportStatus(null);
            }, 3000);
          })
          .catch((e) => {
            setReportStatus('error');
            console.log(e);
          });
      }
    });
  }

  return (
    <div className="fixed shadow-inner max-w-4xl md:relative pin-b pin-x align-top m-auto justify-end md:justify-center p-8 bg-secondary-300 md:rounded w-full flex flex-col">
      <span
        className="absolute top-4 right-5 cursor-pointer"
        role="button"
        tabIndex="0"
        onClick={closeModal}
        onKeyDown={onEscapeClick}
      >
        ✖
      </span>
      <h1 className="text-center mt-5 text-3xl">Report Your Issue</h1>
      <form
        id="reportForm"
        className="flex-1 bg-secondary-300 shadow-md p-4 rounded-lg"
        onSubmit={handleSubmit}
      >
        {reportStatus === 'success' && (
          <div
            className="flex items-center bg-blue-500 text-white text-sm rounded font-bold px-4 py-3"
            role="alert"
          >
            <svg
              className="fill-current w-4 h-4 mr-2"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
            >
              <path d="M12.432 0c1.34 0 2.01.912 2.01 1.957 0 1.305-1.164 2.512-2.679 2.512-1.269 0-2.009-.75-1.974-1.99C9.789 1.436 10.67 0 12.432 0zM8.309 20c-1.058 0-1.833-.652-1.093-3.524l1.214-5.092c.211-.814.246-1.141 0-1.141-.317 0-1.689.562-2.502 1.117l-.528-.88c2.572-2.186 5.531-3.467 6.801-3.467 1.057 0 1.233 1.273.705 3.23l-1.391 5.352c-.246.945-.141 1.271.106 1.271.317 0 1.357-.392 2.379-1.207l.6.814C12.098 19.02 9.365 20 8.309 20z" />
            </svg>
            <p>Your report has been sent successfully!</p>
          </div>
        )}
        {reportStatus === 'error' && (
          <div
            className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative"
            role="alert"
          >
            <span className="block sm:inline">
              Something seriously bad happened.
            </span>
          </div>
        )}

        <textarea
          rows={10}
          className="block w-full mt-4 px-4 py-4 transition-colors duration-150 border-none rounded-md bg-primary-100 text-lg placeholder-primary-text placeholder-opacity-40 bg-opacity-40 text-primary-text text-opacity-40 focus:ring-2 focus:ring-primary-100 focus:ring-opacity-90 focus:outline-none focus:text-primary-text focus:text-opacity-80"
          placeholder="Enter the issue you found"
          name="content"
        />
        <button
          className="p-2 mt-6 w-full transition-colors duration-150 bg-primary-100 uppercase text-primary-text text-sm tracking-wide font-bold rounded-md focus:outline-none hover:bg-primary-200"
          type="submit"
        >
          Submit
        </button>
      </form>
    </div>
  );
};

export default ReportModal;
